/**
 * 게임 엔진 (담당: 박서우) — 화면 없는 TypeScript 함수만 둡니다.
 * 화면은 여기서 내보내는 것만 가져다 씁니다.
 */
export { getAdvice, growthStage } from './advice';
export { adjustTemps, applyWeek, createInitialState, hoursWhere } from './apply-week';
export { ACTION_CARDS, CARD_ORDER, LABOR_PER_WEEK, START_BUDGET } from './cards';
export { EVENT_CHOICES, getChoices } from './event-choices';
export { summarize } from './summary';
export {
  pestAdvice,
  pestDamageSummary,
  pestMood,
  RISK_NAME,
  riskyPests,
  type MentorMood,
  type RiskId,
  type RiskLevel,
} from './pest';
export type * from './types';
