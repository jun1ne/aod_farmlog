/**
 * 등급 (담당: 박서우)
 *
 * 12-09 로직 합치기 결정: 결과 화면 등급은 gradeGame — 내 상품 수확률만으로, 같은 기준(GAME_GRADE_CUTS).
 *   "기본 관리" 비교 기준은 뺌. 조합 난이도는 difficultyStars(모범 대응 GOOD_GAME_PLAN의 상품 수확률)로 별 1~3개.
 *   아래 gradeGrowth·simulateGrowth(기본 관리~모범 대응 위치)는 생육만 보는 점검용(scripts/check-growth.mts)으로만 남김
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
import { basicCareCards, cardSlots, suggestCards } from './actions';
import { applyWeek, createInitialState } from './apply-week';
import { EVENT_CHOICES } from './event-choices';
import { createGrowth, growthResult, growWeek } from './growth';
import { pestDamageSummary, type RiskId } from './pest';
import type { CardId, EventChoice, EventKind, GameSettings, GameState, GameSummary, GrowthResult, WeekData, WeekEvent } from './types';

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

/* ───────────── 생육 + 병해충 합친 판 (12-09 로직 합치기) ───────────── */

/** 매주 무엇을 고를지 정하는 방식 (지금 판 상태를 보고 정할 수 있음 — 병해충 위험 등) */
export type GamePlan = (week: WeekData, state: GameState) => { cards: CardId[]; choice?: EventChoice };

/** 위험 단계 경계 (pest.ts DANGER와 같게) */
const PEST_DANGER = 70;
const INSECTS: RiskId[] = ['thrips', 'whitefly', 'spiderMite', 'aphid'];
/** 병 방제(살균제)가 듣는 병 (pest.ts FUNGICIDE_TARGETS와 같게) */
const FUNGI: RiskId[] = ['grayMold', 'whiteMold', 'lateBlight', 'leafMold', 'earlyBlight', 'powderyMildew'];

/** 마지막 칸(날씨 대응 칸)을 방제로 바꾸거나, 칸이 남으면 더함 */
function putLast(cards: CardId[], card: CardId, slots: number): CardId[] {
  if (cards.includes(card)) return cards;
  return cards.length < slots ? [...cards, card] : [...cards.slice(0, -1), card];
}

/**
 * 모범 대응 (등급 S 기준): 날씨 보고 카드 + 추천 위기 선택 + 병해충 신호.
 * 주 시작 때 해충 위험이 "위험"이면 해충 방제, 곰팡이·역병이 "위험"이면 병 방제 (게임 설정값, 합치기분석 v0.3 문제 A)
 */
export const GOOD_GAME_PLAN: GamePlan = (week, state) => {
  const { cards, choice } = GOOD_PLAN(week);
  const slots = cardSlots(week);
  const risk = state.pest.risk;
  if (INSECTS.some((id) => risk[id] >= PEST_DANGER)) return { cards: putLast(cards, 'pestControl', slots), choice };
  if (FUNGI.some((id) => risk[id] >= PEST_DANGER)) return { cards: putLast(cards, 'fungicide', slots), choice };
  return { cards, choice };
};

/** 한 판을 처음부터 끝까지 정해진 방식으로 진행 (applyWeek 그대로 — 화면과 같은 계산) */
export function simulateGame(weeks: WeekData[], settings: GameSettings, plan: GamePlan): GameState {
  let state = createInitialState(weeks, settings);
  for (const week of weeks.slice(0, state.growth.calendar.totalWeeks)) {
    const { cards, choice } = plan(week, state);
    state = applyWeek(state, week, cards, choice);
  }
  return state;
}

/**
 * 합친 결과 (반올림 전, 12-09 로직 합치기 1단계)
 *   수확률 = 생육 수확률 × (1 − 병해충 수확 감소)
 *   상품 비율 = 생육 상품 비율 − 병해충 흠
 *   상품 수확률 = 수확률 × (상품 무게 비율 − 병해충 흠) = 상품으로 거둔 양 ÷ 피해 없이 다 거뒀을 때 양 → 등급 점수
 * 병해충 피해는 작기 전체 평균으로 곱함. 화방 단위 연결은 2단계(합치기분석 v0.3)
 */
export function gameOutcome(state: GameState) {
  const g = growthResult(state.growth);
  const p = pestDamageSummary(state.pest);
  const harvestPct = g.harvestPct * (1 - p.harvestLossPct / 100);
  const premiumPct = Math.max(0, g.premiumPct - p.qualityLossPct);
  /** 거둔 무게 중 상품 무게 비율 (빛 부족 반영) */
  const premiumWeightShare = g.harvestPct > 0 ? g.premiumHarvestPct / g.harvestPct : 0;
  const premiumHarvestPct = harvestPct * Math.max(0, premiumWeightShare - p.qualityLossPct / 100);
  return { growth: g, pest: p, harvestPct, premiumPct, premiumHarvestPct };
}

/** 등급 점수 = 상품 수확률 % (가중치 없음. KAMIS 시세를 받으면 중품 가격을 더해 예상 매출로 넓힘) */
export function gameScore(state: GameState) {
  return gameOutcome(state).premiumHarvestPct;
}

/**
 * 등급: 내 상품 수확률만으로, 모든 조합에 같은 기준 (12-09 결정 — 기본 관리 비교 기준을 뺌).
 * 조합마다 어려움이 다른 것은 등급이 아니라 난이도(별, difficultyStars)로 보여 줌.
 * 기준값은 게임 설정값 (2025년 4조합 시험으로 정함, docs/로직합치기분석)
 */
export const GAME_GRADE_CUTS: [GameSummary['grade'], number][] = [
  // S: 가장 어려운 단동도 거의 최선으로 관리하면 닿는 값 (12-09 시험: 단동 봄 최선 77%, 가을 75%)
  ['S', 75],
  ['A+', 68],
  ['A', 60],
  ['B+', 52],
  ['B', 40],
];

export function gradeGame(state: GameState) {
  // 화면에 보이는 정수 %(summary.premiumHarvestPct)로 판정 — 보이는 숫자와 등급이 어긋나지 않게 (예: 59.6% → 60% → A)
  const score = Math.round(gameScore(state));
  const grade = GAME_GRADE_CUTS.find(([, cut]) => score >= cut)?.[0] ?? 'C';
  return { grade, score };
}

/** 아무것도 안 한 판 (카드·위기 대응 없음) — 결과 화면 비교 기준 */
export const NOTHING_PLAN: GamePlan = () => ({ cards: [] });

/** 판마다 같은 계산(아무것도 안 함·모범 대응)은 조합·주 데이터마다 한 번만 (주 데이터는 앱 안에서 바뀌지 않음) */
const simCache = new Map<string, GameState>();
function cachedGame(weeks: WeekData[], settings: GameSettings, name: 'nothing' | 'good'): GameState {
  const key = `${settings.greenhouse}_${settings.year}_${settings.season}_${weeks[0]?.startDate}_${weeks.length}_${name}`;
  let st = simCache.get(key);
  if (!st) {
    st = simulateGame(weeks, settings, name === 'nothing' ? NOTHING_PLAN : GOOD_GAME_PLAN);
    simCache.set(key, st);
  }
  return st;
}

/** 아무것도 안 했을 때의 판 (실측 그대로, 물도 안 줌) */
export function nothingGame(weeks: WeekData[], settings: GameSettings) {
  return cachedGame(weeks, settings, 'nothing');
}

/**
 * 조합 난이도 ★1~3: 모범 대응(날씨 추천 카드 + 추천 위기 선택 + 병·해충 위험이면 방제 + 물·곁순)을 해도
 * 상품 수확률이 얼마나 나오는지. 85% 이상 ★, 70% 이상 ★★, 그 아래 ★★★ (게임 설정값)
 */
export const DIFFICULTY_CUTS = { easy: 85, normal: 70 };
export function difficultyStars(weeks: WeekData[], settings: GameSettings): 1 | 2 | 3 {
  const score = gameScore(cachedGame(weeks, settings, 'good'));
  return score >= DIFFICULTY_CUTS.easy ? 1 : score >= DIFFICULTY_CUTS.normal ? 2 : 3;
}
