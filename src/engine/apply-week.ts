import { ACTION_CARDS, LABOR_PER_WEEK, START_BUDGET } from './cards';
import type { CardId, GameState, WeekData } from './types';

/** 30분 간격 값 1칸 = 0.5시간 */
const HOURS_PER_SLOT = 0.5;

/** 새 판의 시작 상태 */
export function createInitialState(): GameState {
  return {
    week: 1,
    budget: START_BUDGET,
    labor: LABOR_PER_WEEK,
    vitality: 80,
    growth: 0,
    fruitSet: 0.8,
    diseaseRisk: 0,
    log: [],
  };
}

/** 값이 기준을 넘은 시간(시간 단위) */
function hoursWhere(values: (number | null)[], test: (v: number) => boolean) {
  return values.filter((v): v is number => v !== null && test(v)).length * HOURS_PER_SLOT;
}

/**
 * 한 주를 진행한다: 지금 상태 + 그 주 실측값 + 고른 카드 → 다음 상태
 *
 * ⚠ 뼈대(임시 계산)입니다. 판정 규칙(기획서 6.2)과 카드 효과(6.3)는 박서우가 채웁니다.
 *   화면은 이 함수의 입출력만 믿고 만들면 됩니다.
 */
export function applyWeek(
  state: GameState,
  weekData: WeekData,
  chosenCards: CardId[],
  eventChoice?: { id: string; cost: number },
): GameState {
  const cost = chosenCards.reduce((sum, id) => sum + ACTION_CARDS[id].cost, 0) + (eventChoice?.cost ?? 0);

  const hotHours = hoursWhere(weekData.temp, (t) => t >= 30);
  const coldHours = hoursWhere(weekData.temp, (t) => t <= 10);
  const goodHours = hoursWhere(weekData.temp, (t) => t >= 15 && t <= 28);

  // TODO(박서우): 6.2 판정 규칙과 6.3 카드 효과로 바꾸기. 아래는 화면 확인용 임시 계산
  const shade = chosenCards.includes('shade') ? 0.5 : 1;
  const curtain = chosenCards.includes('curtain') ? 0.5 : 1;
  const vitalityChange = goodHours / 40 - (hotHours * shade) / 10 - (coldHours * curtain) / 10;

  return {
    ...state,
    week: state.week + 1,
    budget: state.budget - cost,
    labor: LABOR_PER_WEEK,
    vitality: Math.max(0, Math.min(100, state.vitality + vitalityChange)),
    growth: state.growth + goodHours / 10,
    fruitSet: Math.max(0, state.fruitSet - (hotHours * shade) / 500),
    log: [
      ...state.log,
      {
        week: weekData.week,
        cards: chosenCards,
        eventChoice: eventChoice?.id,
        hotHours,
        coldHours,
        note: hotHours > 10 ? '고온 시간이 길었어요' : coldHours > 10 ? '저온 시간이 길었어요' : '무난한 한 주',
      },
    ],
  };
}
