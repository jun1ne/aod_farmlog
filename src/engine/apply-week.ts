import { adjustEnvironment, adjustTemps } from './actions';
import { weekMoney, type WeekMoneyCtx } from './budget';
import { ACTION_CARDS, START_BUDGET } from './cards';
import { assessPests, createPestState, maxPestRisk, pestWeekLog } from './pest';
import type { CardId, EventChoice, GameState, WeekData } from './types';

/** 30분 간격 값 1칸 = 0.5시간 */
const HOURS_PER_SLOT = 0.5;

/** 새 판의 시작 상태 */
export function createInitialState(): GameState {
  return {
    week: 1,
    budget: START_BUDGET,
    vitality: 80,
    water: 55,
    growth: 0,
    fruitSet: 0.85,
    diseaseRisk: 10,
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
 * ⚠ 뼈대(임시 계산)입니다. 판정 규칙(기획서 6.2)과 카드 효과(6.3)는 박서우가 채웁니다.
 *   화면은 이 함수의 입출력만 믿고 만들면 됩니다.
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

  const temps = adjustTemps(weekData.temp, chosenCards, eventChoice);
  const hotHours = hoursWhere(temps, (t) => t >= 30);
  const coldHours = hoursWhere(temps, (t) => t <= 10);
  const goodHours = hoursWhere(temps, (t) => t >= 15 && t <= 28);
  const humidHours = hoursWhere(weekData.humidity, (h) => h >= 90) * (chosenCards.includes('vent') ? 0.6 : 1);

  // 병해충 (담당: 최준원, src/engine/pest.ts). 생육과 같은 "내 온실" 환경(카드 + 위기 선택)을 넣고,
  // 환경 카드는 병해충 쪽에서 다시 적용하지 않음(envAdjusted). 광량은 흐린 날 판정용이라 실측 그대로.
  // 열매·꽃 기간은 판 시작 때 state.pest에 넣은 생육 달력을 따름 (game-store). 달력이 없으면 처음부터 꽃 피는 시기로 봄
  const env = adjustEnvironment(weekData, chosenCards, eventChoice);
  const pestResult = assessPests(state.pest ?? createPestState(weekData.startDate), env.temp, env.humidity, {
    cards: chosenCards,
    flowering: true,
    light: weekData.light,
    envAdjusted: true,
  });

  // TODO(박서우): 6.2 판정 규칙과 6.3 카드 효과로 바꾸기. 아래는 화면 확인용 임시 계산
  const watered = chosenCards.includes('water');
  const water = Math.max(0, Math.min(100, state.water + (watered ? 20 : -8)));
  const overWatered = watered && water > 80 && weekData.week >= 15;
  const prune = chosenCards.includes('prune') ? 3 : 0;
  const light = chosenCards.includes('lighting') ? 1.1 : 1;

  const vitalityChange = goodHours / 40 - hotHours / 12 - coldHours / 12 + prune - Math.abs(water - 55) / 25;

  return {
    ...state,
    week: state.week + 1,
    budget: state.budget - cost,
    installed: week$ ? week$.installed : state.installed,
    water,
    vitality: Math.max(0, Math.min(100, state.vitality + vitalityChange)),
    growth: state.growth + (goodHours / 10) * light,
    fruitSet: Math.max(0.2, Math.min(1, state.fruitSet - hotHours / 400 - (overWatered ? 0.03 : 0) + prune / 300)),
    diseaseRisk: maxPestRisk(pestResult.state),
    pest: pestResult.state,
    dex: eventChoice?.dex && !state.dex.includes(eventChoice.dex) ? [...state.dex, eventChoice.dex] : state.dex,
    log: [
      ...state.log,
      {
        week: weekData.week,
        cards: chosenCards,
        event:
          weekData.event && eventChoice
            ? {
                id: weekData.event.id,
                kind: weekData.event.kind,
                title: weekData.event.title,
                choiceId: eventChoice.id,
                mitigation: eventChoice.mitigation,
              }
            : undefined,
        hotHours,
        coldHours,
        humidHours,
        overWatered,
        pest: pestWeekLog(pestResult.state, pestResult.report),
        money: week$?.items,
      },
    ],
  };
}
