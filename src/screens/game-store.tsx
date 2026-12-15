import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { loadWeeks } from '@/data';
import {
  applyWeek,
  computeCalendar,
  createInitialState,
  getChoices,
  cardSlots,
  summarize,
  type CardId,
  type EventChoice,
  type GameSettings,
  type GameState,
  type WeekData,
} from '@/engine';
// 예산 (최준원 파일): 그 주 장부 계산에 필요한 판 정보
import { choiceCost, harvestShareByWeek, type WeekMoneyCtx } from '@/engine/budget';

import { pestUnlocks, unlocksForWeek } from './dex-unlocks';
import { addRecord, type RecordBook, type RecordResult } from './records';

/**
 * 게임 진행 상태 관리 (담당: 최준원)
 * 화면들이 같은 판을 공유하도록 앱 전체를 감쌉니다. 계산은 모두 엔진(src/engine/)이 합니다.
 *
 * 한 주 흐름: (위기 주면) 이벤트에서 선택 → 남은 노동력으로 할 일 카드 고르기 → "다음 주로"
 *
 * 기기에 저장하는 것 (AsyncStorage, 앱을 지우면 사라짐)
 * - farmlog.dex: 모든 판에서 모은 도감 카드
 * - farmlog.records: 연도 × 작형 × 온실 조합별 최고 기록 (판을 끝까지 했을 때)
 * - farmlog.save: 하던 판 (주가 끝날 때마다 저장, 앱을 껐다 켜도 이어 하기)
 */

type GameContextValue = {
  settings: GameSettings;
  state: GameState;
  weeks: WeekData[];
  /** 지금 진행할 주의 데이터 (다 끝났으면 undefined) */
  currentWeek?: WeekData;
  finished: boolean;
  /** 이번 주 위기에서 고른 선택 (아직 안 골랐으면 undefined) */
  eventChoice?: EventChoice;
  /** 이번 주 남은 노동력 (위기 선택에 쓴 칸을 뺀 값) */
  laborLeft: number;
  /** 이번 주 장부 계산용 판 정보 (화면에서 weekMoney로 이번 주에 쓸 돈·수확 매출을 미리 봄) */
  weekMoneyCtx?: WeekMoneyCtx;
  start: (settings: GameSettings) => void;
  chooseEvent: (choice: EventChoice) => void;
  /** 고른 카드로 이번 주 진행 */
  playWeek: (cards: CardId[]) => void;
  /**
   * ⚠ 개발용: 남은 주를 한 번에 진행해 결과까지 감 (할 일 카드 없음, 위기 선택지는 예산 안에서 무작위)
   * 화면 확인용이라 배포 전에 버튼과 함께 지움
   */
  devFinish: () => void;
  /** 지금까지 모든 판에서 모은 도감 카드 이름 */
  collected: string[];
  /** 진행 밖에서 얻는 도감 카드 (예: 설계에서 제어기를 고르면 '단순 제어와 복합 환경제어') */
  collect: (names: string[]) => void;
  /** 조합별 최고 기록 */
  records: RecordBook;
  /** 방금 끝난 판이 기록에 어떻게 반영됐는지 (결과 화면용) */
  lastResult?: RecordResult;
};

const KEY = { dex: 'farmlog.dex', records: 'farmlog.records', save: 'farmlog.save' } as const;

/**
 * 하던 판 저장 형식 버전. GameState 모양이 바뀌면 올림 → 버전이 다른 저장본은 불러오지 않고 새 판으로 시작
 * 2 (12-07): 병해충 상태에 생육 달력(crop) 추가
 * 3 (12-09): 로직 합치기 — GameState에 생육 상태(growth), WeekLog에 생육 report, 판 길이 = 작기 주 수
 * 4 (12-12): 예산 연결(시작 500만 원, 설치한 설비 installed, 주마다 장부 WeekLog.money) — 생육 합치기와 main 예산을 합침
 */
const SAVE_VERSION = 4;

/** 하던 판 저장 모양 */
type SavedGame = { version: number; settings: GameSettings; state: GameState; eventChoiceId?: string };

/**
 * 한 판에서 진행하는 주: 정식 주부터 수확이 끝나는 주까지 (작기 주 수 = 생육 달력 totalWeeks, 시작 화면에 보이는 주 수와 같음)
 * 주 데이터 파일은 작기보다 길 수 있음 (예: 연동 봄 파일 14주, 작기 13주)
 */
function playWeeks(settings: GameSettings): WeekData[] {
  const all = loadWeeks(settings);
  return all.slice(0, computeCalendar(all, settings).totalWeeks);
}

/** 새 판 상태: 생육 상태(작기 달력·화방) + 같은 달력을 넣은 병해충 상태 */
function newGameState(settings: GameSettings): GameState {
  return createInitialState(playWeeks(settings), settings);
}

function union(a: string[], b: string[]) {
  return [...a, ...b.filter((x) => !a.includes(x))];
}

/** 위기 대응 말고 다른 길(할 일 카드 첫 사용·생육 단계·병해충 첫 발생)로 얻은 도감 카드를 이번 판 기록에 더함 */
function withUnlocks(state: GameState, names: string[]): GameState {
  const dex = union(state.dex, names);
  return dex.length === state.dex.length ? state : { ...state, dex };
}

function save(key: string, value: unknown) {
  AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});
}

async function load<T>(key: string): Promise<T | undefined> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}

const DEFAULT_SETTINGS: GameSettings = { greenhouse: 'multi', season: 'spring', year: 2025 };

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [state, setState] = useState<GameState>(() => newGameState(DEFAULT_SETTINGS));
  const [eventChoice, setEventChoice] = useState<EventChoice>();
  const [collected, setCollected] = useState<string[]>([]);
  const [records, setRecords] = useState<RecordBook>({});
  const [lastResult, setLastResult] = useState<RecordResult>();
  /** 저장된 판을 불러오기 전에 새 판을 시작했으면 불러온 판으로 덮어쓰지 않게 */
  const startedRef = useRef(false);

  // 화면들이 같은 배열을 쓰도록 조합이 바뀔 때만 새로 만듦 (등급 기준 계산을 배열마다 한 번만 하려고)
  const weeks = useMemo(() => playWeeks(settings), [settings]);
  const currentWeek = weeks[state.week - 1];

  // 예산: 주마다 거두는 몫 (생육 달력에서 화방이 익는 주). 기본 경영비는 진행하는 주 수(weeks.length)로 나눔
  const harvestShare = weeks.length ? harvestShareByWeek(weeks, settings) : new Map<number, number>();
  /** 그 주 장부용 판 정보. 매출은 그 시점까지의 수확률·상품 비율로 계산 */
  const moneyCtx = (st: GameState, week: WeekData): WeekMoneyCtx => {
    const sum = summarize(st);
    return { totalWeeks: weeks.length, harvestShare: harvestShare.get(week.week) ?? 0, harvestPct: sum.harvestPct, qualityPct: sum.qualityPct };
  };

  // 앱을 켤 때 기기에 저장된 도감·기록·하던 판 불러오기
  useEffect(() => {
    load<unknown>(KEY.dex).then((saved) => {
      if (Array.isArray(saved)) setCollected((prev) => union(saved.filter((x) => typeof x === 'string'), prev));
    });
    load<RecordBook>(KEY.records).then((saved) => {
      if (saved && typeof saved === 'object') setRecords((prev) => ({ ...saved, ...prev }));
    });
    load<SavedGame>(KEY.save).then((saved) => {
      if (!saved?.settings || !saved.state || startedRef.current) return;
      if (saved.version !== SAVE_VERSION || !saved.state.growth) {
        // 예전 형식으로 저장된 판은 계산이 맞지 않으니 버리고 새 판으로
        AsyncStorage.removeItem(KEY.save).catch(() => {});
        return;
      }
      const savedEvent = loadWeeks(saved.settings)[saved.state.week - 1]?.event;
      setSettings(saved.settings);
      setState(saved.state);
      setEventChoice(savedEvent && getChoices(savedEvent).find((c) => c.id === saved.eventChoiceId));
    });
  }, []);

  const saveGame = (s: GameSettings, st: GameState, choice?: EventChoice) =>
    save(KEY.save, { version: SAVE_VERSION, settings: s, state: st, eventChoiceId: choice?.id } satisfies SavedGame);

  /** 한 주(또는 여러 주)를 진행한 뒤 상태 반영·도감·기록·하던 판 저장 */
  const commit = (next: GameState) => {
    startedRef.current = true;
    setState(next);
    setEventChoice(undefined);

    const merged = union(collected, next.dex);
    if (merged.length !== collected.length) {
      setCollected(merged);
      save(KEY.dex, merged);
    }

    if (next.week > weeks.length) {
      // 마지막 주가 끝남 → 기록 남기고 하던 판 지우기
      const { book, result } = addRecord(records, settings, summarize(next));
      setRecords(book);
      setLastResult(result);
      save(KEY.records, book);
      AsyncStorage.removeItem(KEY.save).catch(() => {});
    } else {
      saveGame(settings, next);
    }
  };

  const value: GameContextValue = {
    settings,
    state,
    weeks,
    currentWeek,
    finished: !currentWeek,
    eventChoice,
    // 한 주에 고를 수 있는 할 일 카드 수: 항상 2장 (위기 주는 위기 대응이 1장 더해짐)
    laborLeft: currentWeek ? cardSlots(currentWeek) : 0,
    weekMoneyCtx: currentWeek ? moneyCtx(state, currentWeek) : undefined,
    start: (next) => {
      startedRef.current = true;
      const fresh = newGameState(next);
      setSettings(next);
      setState(fresh);
      setEventChoice(undefined);
      setLastResult(undefined);
      saveGame(next, fresh);
    },
    chooseEvent: (choice) => {
      startedRef.current = true;
      setEventChoice(choice);
      saveGame(settings, state, choice);
    },
    playWeek: (cards) => {
      if (!currentWeek) return;
      const next = applyWeek(state, currentWeek, cards, eventChoice, moneyCtx(state, currentWeek));
      commit(withUnlocks(next, [...unlocksForWeek(currentWeek.week, cards), ...pestUnlocks(next)]));
    },
    devFinish: () => {
      let next = state;
      for (let i = state.week - 1; i < weeks.length; i++) {
        const week = weeks[i];
        // 예산 안에서 고를 수 있는 대응 중 무작위 (게임 화면과 같은 규칙)
        const cur = next;
        const choices = week.event ? getChoices(week.event).filter((c) => choiceCost(c, week, cur.installed) <= cur.budget) : [];
        const choice = i === state.week - 1 && eventChoice ? eventChoice : choices[Math.floor(Math.random() * choices.length)];
        next = applyWeek(next, week, [], choice, moneyCtx(next, week));
        next = withUnlocks(next, [...unlocksForWeek(week.week, []), ...pestUnlocks(next)]);
      }
      commit(next);
    },
    collected,
    collect: (names: string[]) => {
      const merged = union(collected, names);
      if (merged.length === collected.length) return;
      setCollected(merged);
      save(KEY.dex, merged);
    },
    records,
    lastResult,
  };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame() {
  const value = useContext(GameContext);
  if (!value) throw new Error('useGame은 GameProvider 안에서만 쓸 수 있어요');
  return value;
}
