/**
 * 한 작기 진행 (담당: 최준원). 계산은 엔진(src/engine, 담당: 박서우)에 맡기고 여기서는 이어 붙이기만 함.
 * - applyWeek 하나가 내 온실 환경 → 병해충(assessPests) → 생육(growWeek)을 차례로 계산 (12-12 로직 합치기)
 * - 결과 수확률은 gameOutcome (생육 수확률 × 병해충 피해)
 * - 관리: 엔진의 기본 관리(basicCareCards: 물 주기·곁순 따기)에 설정값의 관수와 고른 방제를 더함
 * - 온실 기록·바깥 날씨 (12-15 박서우): 고른 지역 대표 농가의 실제 1시간 기록 (src/data/farm-season.ts). 예전 파주 기록은 안 씀
 */
import { farmSeason, farmSeasons } from '@/data/farm-season';
import {
  applyWeek,
  basicCareCards,
  computeCalendar,
  createInitialState,
  FARM_KG_PER_TRUSS,
  gameOutcome,
  growthStageOfWeek,
  pestAdvice,
  trussCountOf,
  type CardId,
  type EventChoice,
  type GameSettings,
  type GameState,
  type GrowthState,
  type WeekData,
} from '@/engine';
import { priceOf } from '@/engine/budget';
import { RISK_NAME, type RiskId } from '@/engine/pest';

import type { FarmPlan } from './farm-plan';
import { addDays, simulateWeek, sumHeat, type MyWeek, type Setpoints } from './greenhouse';
import { regionOf } from './regions';
import { rentAreaOf } from './rental';

export const PEST_IDS: RiskId[] = ['thrips', 'whitefly', 'spiderMite', 'aphid'];
export const CAUTION = 40;
export const DANGER = 70;

/** 방제 선택: 해충 방제(살충제) / 병 방제(살균제) — 엔진 카드 pestControl·fungicide, 각 39,500원 */
export type PestPlan = 'pestControl' | 'fungicide' | null;

const structureOf = (plan: FarmPlan) => (plan.structure === 'single' && plan.mode !== 'rent' ? 'single' : 'multi');

/** 고른 지역·작형의 농가 기록 (온실 구조에 따라 단동 보정) */
function farmOf(plan: FarmPlan) {
  return farmSeason(regionOf(plan.region).id, plan.season, structureOf(plan));
}

/** 엔진 시작 조건: 정식일·기록 끝은 농가 기록 그대로 (작기 상한 capDate = 기록 마지막 날) */
export function settingsOf(plan: FarmPlan): GameSettings {
  const { crop } = farmOf(plan);
  return {
    greenhouse: structureOf(plan),
    season: Number(crop.plant.slice(5, 7)) <= 6 ? 'spring' : 'autumn',
    year: Number(crop.plant.slice(0, 4)),
    capDate: crop.to,
    // 4화방 고정 대신 작기 안에 익을 수 있는 화방까지 (농가마다 작기 길이가 달라서)
    autoTopping: true,
  };
}

/** 화면에 보일 작형 이름 (예: "장기재배") */
export function seasonLabel(plan: FarmPlan) {
  const opts = farmSeasons(regionOf(plan.region).id);
  return (opts.find((o) => o.id === plan.season) ?? opts[0]).name;
}

/** 판 전체에 쓰는 고정 자료 */
export function seasonData(plan: FarmPlan) {
  const settings = settingsOf(plan);
  const farm = farmOf(plan);
  const calendar = computeCalendar(farm.weeks, settings);
  const total = Math.min(farm.weeks.length, calendar.totalWeeks);
  return { settings, weeks: farm.weeks.slice(0, total), calendar, weather: farm.weather, crop: farm.crop };
}

export type SeasonCore = { state: GameState; growth: GrowthState };

export function newSeason(plan: FarmPlan): SeasonCore {
  const { settings, weeks } = seasonData(plan);
  const state = createInitialState(weeks, settings);
  return { state, growth: state.growth };
}

export type TrussView = {
  no: number;
  state: '아직' | '꽃눈' | '꽃 · 착과' | '초록 열매' | '익는 중' | '수확';
  flowerDate: string;
  harvestDate: string | null;
  malformed: number;
  cracked: number;
};

export type WeekResult = {
  week: number;
  startDate: string;
  stage: string;
  heatWon: number;
  choiceCost: number;
  pestCost: number;
  choiceLabel?: string;
  issueTitle?: string;
  minTemp: number;
  /** 주 마지막 칸의 내 온실 온도·습도 (시작 화면 칩) */
  endTemp: number | null;
  endHumidity: number | null;
  maxTemp: number;
  coldHours: number;
  hotHours: number;
  vitality: number;
  milestones: string[];
  trusses: TrussView[];
  /** 위험 점수 높은 순 (상위 3개) */
  risks: { id: RiskId; name: string; value: number; pest: boolean }[];
  outbreaks: string[];
  pestText: string | null;
  /** 이번 주 바뀐 것 (화방별 기형과·열과 증가) */
  changes: string[];
};

export function trussViews(growth: GrowthState, endDate: string): TrussView[] {
  return growth.trusses.map((t) => {
    const fl = t.flowerDate, hv = t.harvestDate;
    let state: TrussView['state'];
    if (hv && endDate >= hv) state = '수확';
    else if (endDate < addDays(fl, -7)) state = '아직';
    else if (endDate < fl) state = '꽃눈';
    else if (endDate < addDays(fl, 7)) state = '꽃 · 착과';
    else if (!hv || endDate < addDays(hv, -10)) state = '초록 열매';
    else state = '익는 중';
    return { no: t.no, state, flowerDate: fl, harvestDate: hv, malformed: t.malformed, cracked: t.cracked };
  });
}

/** 한 주를 엔진에 넣어 진행 */
export function runWeek(
  plan: FarmPlan,
  core: SeasonCore,
  weekIndex: number,
  my: MyWeek,
  sp: Setpoints,
  pestPlan: PestPlan,
  choice?: { choice: EventChoice; title: string },
): { core: SeasonCore; result: WeekResult } {
  const { weeks, calendar } = seasonData(plan);
  const week = weeks[weekIndex];
  const myData: WeekData = { ...week, temp: my.temp, humidity: my.humidity, event: undefined };
  // 관수량: 적게 = 기본 관리(물 주기·곁순 따기 번갈아), 보통·많이 = 매주 물 주기
  let cards: CardId[] = basicCareCards(week.week);
  if (sp.waterPerDay > 0 && !cards.includes('water')) cards = [...cards, 'water'];
  if (pestPlan) cards = [...cards, pestPlan];

  const before = core.growth.trusses.map((t) => ({ m: t.malformed, c: t.cracked }));
  // 위기 대응 효과는 simulateWeek가 이미 myData에 넣었으므로 applyWeek에는 다시 넘기지 않음
  const state = applyWeek(core.state, myData, cards);
  const g = { growth: state.growth, report: state.log[state.log.length - 1].growth };
  const pest = state.pest;

  const endDate = addDays(week.startDate, 6);
  const changes: string[] = [];
  g.growth.trusses.forEach((t, i) => {
    const dm = (t.malformed - before[i].m) * 100, dc = (t.cracked - before[i].c) * 100;
    if (dm >= 0.1) changes.push(`${t.no}화방 기형과 +${dm.toFixed(1)}%`);
    if (dc >= 0.1) changes.push(`${t.no}화방 열과 +${dc.toFixed(1)}%`);
  });
  const temps = my.temp.filter((t): t is number => t !== null);
  const risks = (Object.keys(pest.risk) as RiskId[])
    .map((id) => ({ id, name: RISK_NAME[id], value: Math.round(pest.risk[id]), pest: PEST_IDS.includes(id) }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 3);

  return {
    core: { state, growth: g.growth },
    result: {
      week: week.week,
      startDate: week.startDate,
      stage: growthStageOfWeek(calendar, week.week),
      heatWon: sumHeat(my),
      choiceCost: choice?.choice.cost ?? 0,
      pestCost: pestPlan ? 39_500 : 0,
      choiceLabel: choice?.choice.label,
      issueTitle: choice?.title,
      minTemp: Math.min(...temps),
      endTemp: lastValue(my.temp),
      endHumidity: lastValue(my.humidity),
      maxTemp: Math.max(...temps),
      coldHours: g.report.coldHours,
      hotHours: g.report.hotHours,
      vitality: Math.round(g.growth.vitality),
      milestones: g.report.milestones,
      trusses: trussViews(g.growth, endDate),
      risks,
      outbreaks: pest.outbreaks.map((id) => RISK_NAME[id]),
      pestText: pestAdviceText(state),
      changes,
    },
  };
}

function lastValue(xs: (number | null)[]) {
  for (let i = xs.length - 1; i >= 0; i--) if (xs[i] !== null) return xs[i];
  return null;
}

function pestAdviceText(state: GameState) {
  return state.pest ? pestAdvice(state.pest) : null;
}

export type SeasonSummary = {
  harvestPct: number;
  premiumPct: number;
  heatWon: number;
  otherWon: number;
  /** 이번 작기 수확량 kg (내 면적 전체) */
  kg: number;
  /** 10a(1,000㎡)당 수확량 kg — 내 결과 / 수확률 100%(실제 중간 농가 수준)일 때 */
  kgPer10a: number;
  potentialKgPer10a: number;
  /** 시세로 계산한 이번 작기 매출(원) */
  revenueWon: number;
  /** 원인별로 잃은 열매 비율 % */
  lost: { cold: number; heat: number; crack: number };
};

/**
 * 작기 요약. 매출 = 수확량 × 수확 달 시세(KAMIS 2025)
 * 수확량 = 화방 수(작기 달력) × 포기 수 × 포기당 화방 하나 수량(FARM_KG_PER_TRUSS 0.268kg, 농진청 현장 농가 출하 실측) × 수확률
 * 포기 수 = 면적(평) × 그 지역 대표 농가 재식밀도(주/평). 12-17 박서우: 예전 9,800kg/10a(길잡이 3화방 적심 단기재배)는
 * 18주 작기와 48주 장기재배에 같은 값이라 바꿈 — 실제 장기재배 출하는 10a당 2~3만kg
 */
const M2_PER_PYEONG = 3.3058;

export function potentialKgPer10a(plan: FarmPlan) {
  const { calendar, crop } = seasonData(plan);
  return trussCountOf(calendar) * (1000 / M2_PER_PYEONG) * crop.density * FARM_KG_PER_TRUSS;
}

export function summarizeSeason(plan: FarmPlan, core: SeasonCore, results: WeekResult[]): SeasonSummary {
  const o = gameOutcome(core.state);
  const r = { ...o.growth, harvestPct: o.harvestPct, premiumPct: o.premiumPct };
  const area = plan.mode === 'rent' ? rentAreaOf(plan) : plan.area;
  const { calendar } = seasonData(plan);
  const harvestMonth = Number((calendar.firstHarvestDate ?? calendar.harvestEndDate).slice(5, 7));
  const potential10a = potentialKgPer10a(plan);
  const kgPer10a = potential10a * (r.harvestPct / 100);
  const kg = (kgPer10a * area) / 1000;
  const pot = Math.max(1, r.potentialFruits);
  return {
    harvestPct: Math.round(r.harvestPct),
    premiumPct: Math.round(r.premiumPct),
    kg: Math.round(kg),
    kgPer10a: Math.round(kgPer10a),
    potentialKgPer10a: Math.round(potential10a),
    heatWon: results.reduce((s, w) => s + w.heatWon, 0),
    otherWon: results.reduce((s, w) => s + w.choiceCost + w.pestCost, 0),
    revenueWon: kg * priceOf(harvestMonth),
    lost: {
      cold: (r.lostBy.cold / pot) * 100,
      heat: ((r.lostBy.heat + r.lostBy.warmNight) / pot) * 100,
      crack: (r.lostBy.crack / pot) * 100,
    },
  };
}

export type { MyWeek };
export { simulateWeek };
