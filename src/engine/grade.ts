/**
 * 등급 (담당: 박서우)
 *
 * 조합(온실 × 작형)마다 날씨가 달라 쉬운 판과 어려운 판이 있습니다(연동 반촉성은 쉽고 연동 억제는 어려움).
 * 그래서 수확률을 그대로 자르지 않고, 같은 판을 두 가지로 미리 계산해 그 사이 어디쯤인지로 등급을 매깁니다.
 *   기본 관리 = 실제 농부처럼 물·곁순만 (위기 대응 없음)          → B 근처
 *   모범 대응 = 기본 관리 + 날씨 보고 카드(suggestCards) + 추천 위기 선택 → S 근처
 *
 *   점수 = 수확률 × 0.7 + 상품 비율 × 0.3
 *   위치 = (내 점수 − 기본 관리 점수) ÷ (모범 대응 점수 − 기본 관리 점수)   (분모는 최소 3점)
 *   S ≥ 1.0 · A+ ≥ 0.7 · A ≥ 0.4 · B+ ≥ 0.1 · B ≥ −0.5 · C 그 아래
 * 기준은 게임 설정값입니다.
 */
import { basicCareCards, suggestCards } from './actions';
import { EVENT_CHOICES } from './event-choices';
import { createGrowth, growthResult, growWeek } from './growth';
import type { CardId, EventChoice, EventKind, GameSettings, GameSummary, GrowthResult, WeekData, WeekEvent } from './types';

export const GRADE_RULES = {
  harvestWeight: 0.7,
  premiumWeight: 0.3,
  /** 기본 관리와 모범 대응의 차이가 너무 작은 판에서 등급이 출렁이지 않게 */
  minSpread: 3,
  cuts: [
    ['S', 1],
    ['A+', 0.7],
    ['A', 0.4],
    ['B+', 0.1],
    ['B', -0.5],
  ] as [GameSummary['grade'], number][],
};

/** 위기 종류별 추천 선택 (모범 대응 기준) */
export const RECOMMENDED_CHOICE: Record<EventKind, string> = {
  heat: 'vent-max',
  cold: 'curtain',
  humid: 'leaf',
  dark: 'lighting',
};

export function recommendedChoice(event: WeekEvent): EventChoice {
  const list = EVENT_CHOICES[event.kind];
  return list.find((c) => c.id === RECOMMENDED_CHOICE[event.kind]) ?? list[0];
}

/** 매주 무엇을 고를지 정하는 방식 */
export type WeekPlan = (week: WeekData) => { cards: CardId[]; choice?: EventChoice };

export const BASIC_PLAN: WeekPlan = (week) => ({ cards: basicCareCards(week.week) });
export const GOOD_PLAN: WeekPlan = (week) => {
  const choice = week.event ? recommendedChoice(week.event) : undefined;
  return { cards: suggestCards(week, choice), choice };
};

/** 한 판을 처음부터 끝까지 정해진 방식으로 계산 */
export function simulateGrowth(weeks: WeekData[], settings: GameSettings, plan: WeekPlan): GrowthResult {
  let growth = createGrowth(weeks, settings);
  for (const week of weeks.slice(0, growth.calendar.totalWeeks)) {
    const { cards, choice } = plan(week);
    growth = growWeek(growth, week, cards, choice).growth;
  }
  return growthResult(growth);
}

export function growthScore(result: GrowthResult) {
  return result.harvestPct * GRADE_RULES.harvestWeight + result.premiumPct * GRADE_RULES.premiumWeight;
}

/** 내 결과의 등급. 기본 관리·모범 대응 점수도 함께 돌려줘 결과 화면 비교에 씀 */
export function gradeGrowth(result: GrowthResult, weeks: WeekData[], settings: GameSettings) {
  const score = growthScore(result);
  const basicScore = growthScore(simulateGrowth(weeks, settings, BASIC_PLAN));
  const goodScore = growthScore(simulateGrowth(weeks, settings, GOOD_PLAN));
  const position = (score - basicScore) / Math.max(GRADE_RULES.minSpread, goodScore - basicScore);
  const grade = GRADE_RULES.cuts.find(([, cut]) => position >= cut)?.[0] ?? 'C';
  const round1 = (v: number) => Math.round(v * 10) / 10;
  return { grade, score: round1(score), basicScore: round1(basicScore), goodScore: round1(goodScore), position: Math.round(position * 100) / 100 };
}
