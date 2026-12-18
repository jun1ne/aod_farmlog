import { adjustEnvironment } from './actions';
import { weekMoney, type WeekMoneyCtx } from './budget';
import { ACTION_CARDS, START_BUDGET } from './cards';
import { createGrowth, growWeek } from './growth';
import { assessPests, createPestState, maxPestRisk, pestWeekLog } from './pest';
import type { CardId, EventChoice, GameSettings, GameState, WeekData } from './types';

/** 30분 간격 값 1칸 = 0.5시간 */
const HOURS_PER_SLOT = 0.5;

/**
 * 새 판의 시작 상태 (12-09 로직 합치기)
 * 생육 상태(작기 달력·화방)를 실측 온도로 만들고, 병해충 상태에도 같은 달력을 넣어
 * 열매 썩음·균핵병 기간을 화방 날짜로 맞춤.
 */
export function createInitialState(weeks: WeekData[], settings: GameSettings): GameState {
  const growth = createGrowth(weeks, settings);
  const pest = createPestState(weeks[0]?.startDate ?? null, growth.calendar);
  return {
    week: 1,
    budget: START_BUDGET,
    vitality: growth.vitality,
    water: growth.water,
    growth,
    diseaseRisk: maxPestRisk(pest),
    pest,
    dex: [],
    log: [],
  };
}

/** 값이 기준을 만족한 시간(시간 단위) */
export function hoursWhere(values: (number | null)[], test: (v: number) => boolean) {
  return values.filter((v): v is number => v !== null && test(v)).length * HOURS_PER_SLOT;
}

/**
 * 한 주를 진행한다: 지금 상태 + 그 주 실측값 + 고른 카드 (+ 위기 선택) → 다음 상태
 *
 * 순서 (docs/로직합치기분석 v0.3 설계)
 *  ① 내 온실 환경 = 실측(실제 농부의 관리) + 카드 + 위기 선택 (actions.ts adjustEnvironment)
 *  ② 병해충 (pest.ts, 담당 최준원): 같은 환경 + 행동 카드(물·곁순·방제) + 생육 달력
 *  ③ 생육 (growth.ts, 담당 박서우): 같은 환경 + 카드 → 화방별 착과·기형과·열과·활력·수분
 * 병해충 피해는 지금(1단계) 결과 계산(summary.ts)에서 생육 수확률에 곱함. 화방 단위 연결은 2단계.
 */
export function applyWeek(
  state: GameState,
  weekData: WeekData,
  chosenCards: CardId[],
  eventChoice?: EventChoice,
  /** 예산 계산에 쓸 판 정보 (budget.ts, 담당: 최준원). 없으면 예전처럼 카드 cost만 뺌 */
  money?: WeekMoneyCtx,
): GameState {
  // 예산 (budget.ts): 설비 설치 몫·운영비·소모·난방(실측 온도)·기본 경영비를 빼고, 수확하는 주엔 매출을 더함
  const week$ = money ? weekMoney(state.installed ?? [], weekData, chosenCards, eventChoice, money) : null;
  const cost = week$
    ? week$.spent - week$.income
    : chosenCards.reduce((sum, id) => sum + ACTION_CARDS[id].cost, 0) + (eventChoice?.cost ?? 0);

  // ① 내 온실 환경. 광량은 병해충 쪽 흐린 날 판정용이라 실측 그대로 넘김
  const env = adjustEnvironment(weekData, chosenCards, eventChoice);

  // ② 병해충. 환경 카드는 env에 이미 들어 있어 다시 적용하지 않음(envAdjusted).
  // 위기 선택의 보온 커튼도 "커튼 친 밤은 잎이 덜 젖음" 판정을 받도록 카드 목록에 넣어 넘김
  const curtainByChoice = eventChoice?.effects.includes('curtain') && !chosenCards.includes('curtain');
  const pestCards: CardId[] = curtainByChoice ? [...chosenCards, 'curtain'] : chosenCards;
  // ③ 생육 (병해충과 서로 안 기대서 먼저 계산 — 흙이 과습한 날 수를 병해충에 넘기려고, 12-17 최준원)
  const { growth, report } = growWeek(state.growth, weekData, chosenCards, eventChoice);

  const pestResult = assessPests(state.pest, env.temp, env.humidity, {
    cards: pestCards,
    light: weekData.light,
    envAdjusted: true,
    // 풋마름병·뿌리역병의 "흙이 젖음"은 생육의 흙 수분으로 판정 (12-17)
    soilWetDays: report.wetDays,
  });

  return {
    ...state,
    week: state.week + 1,
    budget: state.budget - cost,
    installed: week$ ? week$.installed : state.installed,
    growth,
    vitality: growth.vitality,
    water: growth.water,
    diseaseRisk: maxPestRisk(pestResult.state),
    pest: pestResult.state,
    dex: eventChoice?.dex && !state.dex.includes(eventChoice.dex) ? [...state.dex, eventChoice.dex] : state.dex,
    log: [
      ...state.log,
      {
        week: weekData.week,
        cards: chosenCards,
        event: weekData.event
          ? {
              id: weekData.event.id,
              kind: weekData.event.kind,
              title: weekData.event.title,
              choiceId: eventChoice?.id ?? 'none',
            }
          : undefined,
        growth: report,
        pest: pestWeekLog(pestResult.state, pestResult.report),
        money: week$?.items,
      },
    ],
  };
}
