import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { SAMPLE_WEEKS } from '@/data/sample-weeks';
import {
  applyWeek,
  createInitialState,
  LABOR_PER_WEEK,
  type CardId,
  type EventChoice,
  type GameSettings,
  type GameState,
  type WeekData,
} from '@/engine';

/**
 * 게임 진행 상태 관리 (담당: 최준원)
 * 화면들이 같은 판을 공유하도록 앱 전체를 감쌉니다. 계산은 모두 엔진(src/engine/)이 합니다.
 *
 * 한 주 흐름: (위기 주면) 이벤트에서 선택 → 남은 노동력으로 할 일 카드 고르기 → "다음 주로"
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
  start: (settings: GameSettings) => void;
  chooseEvent: (choice: EventChoice) => void;
  /** 고른 카드로 이번 주 진행 */
  playWeek: (cards: CardId[]) => void;
  /** 지금까지 모든 판에서 모은 도감 카드 이름 (기기에 저장) */
  collected: string[];
};

const DEX_STORAGE_KEY = 'farmlog.dex';

function union(a: string[], b: string[]) {
  return [...a, ...b.filter((x) => !a.includes(x))];
}

const DEFAULT_SETTINGS: GameSettings = { greenhouse: 'multi', season: 'spring', year: 2024 };

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [state, setState] = useState<GameState>(createInitialState);
  const [eventChoice, setEventChoice] = useState<EventChoice>();
  const [collected, setCollected] = useState<string[]>([]);

  // 앱을 켤 때 전에 모은 도감 카드 불러오기
  useEffect(() => {
    AsyncStorage.getItem(DEX_STORAGE_KEY)
      .then((raw) => {
        const saved: unknown = raw ? JSON.parse(raw) : [];
        if (Array.isArray(saved)) setCollected((prev) => union(saved.filter((x) => typeof x === 'string'), prev));
      })
      .catch(() => {});
  }, []);
  // TODO: settings(온실·작형·연도)에 맞는 실제 JSON으로 바꾸기. 지금은 가짜 데이터 하나
  const weeks = SAMPLE_WEEKS;

  const currentWeek = weeks[state.week - 1];

  const value: GameContextValue = {
    settings,
    state,
    weeks,
    currentWeek,
    finished: !currentWeek,
    eventChoice,
    laborLeft: LABOR_PER_WEEK - (eventChoice?.labor ?? 0),
    start: (next) => {
      setSettings(next);
      setState(createInitialState());
      setEventChoice(undefined);
    },
    chooseEvent: setEventChoice,
    playWeek: (cards) => {
      if (!currentWeek) return;
      const next = applyWeek(state, currentWeek, cards, eventChoice);
      setState(next);
      setEventChoice(undefined);
      const merged = union(collected, next.dex);
      if (merged.length !== collected.length) {
        setCollected(merged);
        AsyncStorage.setItem(DEX_STORAGE_KEY, JSON.stringify(merged)).catch(() => {});
      }
    },
    collected,
  };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame() {
  const value = useContext(GameContext);
  if (!value) throw new Error('useGame은 GameProvider 안에서만 쓸 수 있어요');
  return value;
}
