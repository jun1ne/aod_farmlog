/**
 * 게임 엔진 (담당: 박서우) — 화면 없는 TypeScript 함수만 둡니다.
 * 화면은 여기서 내보내는 것만 가져다 씁니다.
 */
export { getAdvice, growthStage } from './advice';
export {
  ACTION_RULES,
  adjustEnvironment,
  adjustTemps,
  basicCareCards,
  cardSlots,
  cardsCoveredBy,
  resolveEffects,
  suggestCards,
  weekSigns,
} from './actions';
export type { WeekEnvironment } from './actions';
export { applyWeek, createInitialState, hoursWhere } from './apply-week';
export { ACTION_CARDS, CARD_ORDER, LABOR_PER_WEEK, START_BUDGET } from './cards';
export { EVENT_CHOICES, getChoices } from './event-choices';
export {
  computeCalendar,
  createGrowth,
  dailyMeans,
  FARM_KG_PER_TRUSS,
  growthResult,
  growthStageOfWeek,
  growWeek,
  GROWTH_RULES,
  plantDateOf,
  ripenRate,
  SEASON_DATES,
  TRUSS_COUNT,
  TOPPING_MARGIN_DAYS,
  trussCountOf,
  trussRate,
} from './growth';
export {
  BASIC_PLAN,
  gameOutcome,
  gameScore,
  GOOD_GAME_PLAN,
  GOOD_PLAN,
  GRADE_RULES,
  gradeGame,
  gradeGrowth,
  difficultyStars,
  DIFFICULTY_CUTS,
  GAME_GRADE_CUTS,
  nothingGame,
  NOTHING_PLAN,
  growthScore,
  RECOMMENDED_CHOICE,
  recommendedChoice,
  simulateGame,
  simulateGrowth,
} from './grade';
export type { GamePlan, WeekPlan } from './grade';
export { summarize } from './summary';
export {
  createPestState,
  cropWindowFromCalendar,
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
