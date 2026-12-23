/**
 * 한 작기 진행 (담당: 최준원). 계산은 엔진(src/engine, 담당: 박서우)에 맡기고 여기서는 이어 붙이기만 함.
 * - applyWeek 하나가 내 온실 환경 → 병해충(assessPests) → 생육(growWeek)을 차례로 계산 (12-12 로직 합치기)
 * - 결과 수확률은 gameOutcome (생육 수확률 × 병해충 피해)
 * - 관리: 엔진의 기본 관리(basicCareCards: 물 주기·곁순 따기)에 설정값의 관수와 고른 방제를 더함
 * - 12-15: 주 자료는 지역 대표 농가 기록(FARM_DATA, 1시간 간격)의 고른 작기에서 만듦. 엔진은 30분 칸(336)을 받으므로
 *   한 시간 값을 두 칸에 똑같이 넣음. 작기 길이는 엔진 달력(computeCalendar)이 정함 — 1년 작기는 엔진 쪽 맞춤(박서우) 뒤 늘어남
 */
import type { FarmData } from '@/data/farms';
import {
  applyWeek,
  basicCareCards,
  computeCalendar,
  createInitialState,
  FARM_KG_PER_TRUSS,
  gameOutcome,
  growthStageOfWeek,
  pestAdvice,
  pestDamageSummary,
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
import { addDays, DEFAULT_SETPOINTS, simulateWeek, sumHeat, type MyWeek, type Setpoints } from './greenhouse';
import { handCards, type HandWork } from './hand-work';
import { sumOpex, weekOpex, type OpexPart, type WeekOpex } from './opex';
import { cropOf, dateAtHour, estimatedHours, farmOf } from './regions';
import { rentAreaOf } from './rental';

export const PEST_IDS: RiskId[] = ['thrips', 'whitefly', 'spiderMite', 'aphid'];
export const CAUTION = 40;
export const DANGER = 70;
/** 관수 "보통": 주 시작 때 흙 수분이 이 아래면 그 주에 물을 더 줌 (엔진 마름 기준 dryBelow 30 + 한 주 마르는 양 여유, 게임 설정값) */
const WATER_TOP_UP_BELOW = 50;

/** 방제 선택: 해충 방제(살충제) / 병 방제(살균제) — 엔진 카드 pestControl·fungicide, 각 39,500원 */
export type PestPlan = 'pestControl' | 'fungicide' | null;

export function settingsOf(plan: FarmPlan): GameSettings {
  const crop = cropOf(plan.region, plan.season);
  const month = Number(crop.plant.slice(5, 7));
  return {
    greenhouse: plan.structure === 'single' && plan.mode !== 'rent' ? 'single' : 'multi',
    season: month >= 7 ? 'autumn' : 'spring',
    year: Number(crop.plant.slice(0, 4)),
    // 작기 상한 = 농가 기록 마지막 날, 4화방 고정 대신 작기 안에 익을 수 있는 화방까지 (12-15 박서우 엔진, PR #18)
    capDate: crop.to,
    autoTopping: true,
  };
}

/**
 * 바깥 일사(MJ/㎡·h) → 온실 안 광량(PPFD μmol/㎡/s). 농가 기록에 안쪽 광량이 없어 바깥 일사로 어림함 (게임 설정값):
 * W/㎡ = MJ × 10⁶ ÷ 3600, 광합성 유효광 45%, 1 W = 4.57 μmol, 피복 투과율 70%
 */
const solarToPpfd = (mj: number | null) => (mj === null ? null : ((mj * 1e6) / 3600) * 0.45 * 4.57 * 0.7);

const twice = <V,>(xs: V[]) => xs.flatMap((v) => [v, v]);

function buildWeeks(farm: FarmData, hourFrom: number, hourTo: number): { weeks: WeekData[]; est: boolean[][] } {
  const estSet = estimatedHours(farm);
  const weeks: WeekData[] = [];
  const est: boolean[][] = [];
  for (let h0 = hourFrom, w = 1; h0 + 168 <= hourTo + 1; h0 += 168, w++) {
    const sl = <V,>(xs: V[]) => twice(xs.slice(h0, h0 + 168));
    const e = Array.from({ length: 168 }, (_, i) => estSet.has(h0 + i));
    weeks.push({
      week: w,
      startDate: dateAtHour(farm, h0),
      temp: sl(farm.inside.temp),
      humidity: sl(farm.inside.humidity),
      co2: sl(farm.inside.co2),
      light: sl(farm.outside.solar.map(solarToPpfd)),
      filled: e.flatMap((v, i) => (v ? [i * 2, i * 2 + 1] : [])),
    });
    est.push(e);
  }
  return { weeks, est };
}

const cache = new Map<string, ReturnType<typeof makeSeasonData>>();

function makeSeasonData(plan: FarmPlan) {
  const settings = settingsOf(plan);
  const farm = farmOf(plan.region);
  const crop = cropOf(plan.region, plan.season);
  const { weeks, est } = buildWeeks(farm, crop.hourFrom, crop.hourTo);
  const calendar = computeCalendar(weeks, settings);
  const total = Math.min(weeks.length, calendar.totalWeeks);
  const slice = <V,>(xs: V[]) => xs.slice(crop.hourFrom, crop.hourFrom + total * 168);
  return {
    settings,
    farm,
    crop,
    weeks: weeks.slice(0, total),
    calendar,
    /** 주마다 168시간: 추정 구간인 시각 */
    estimated: est.slice(0, total),
    /** 작기 첫 주부터 시간별 바깥 기온·일사 (농가 바깥 센서) */
    weather: { temp: slice(farm.outside.temp), solar: slice(farm.outside.solar) },
  };
}

/** 판 전체에 쓰는 고정 자료 (지역·작기·온실 구조가 같으면 다시 만들지 않음) */
export function seasonData(plan: FarmPlan) {
  const key = `${plan.region}|${plan.season}|${plan.structure}|${plan.mode}`;
  let d = cache.get(key);
  if (!d) {
    d = makeSeasonData(plan);
    cache.set(key, d);
  }
  return d;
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
  /** 한 주 운영비 항목별 (난방·장비 전기·CO2 연료·비료·자재·그 밖, src/sim/opex.ts). 12-23 전 저장본엔 없음 */
  opex?: WeekOpex;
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
  /** outbreaks와 같은 순서: 해충이면 true (방제 종류 고르기, 12-23. 예전 저장본엔 없음) */
  outbreakIsPest?: boolean[];
  /** 이번 주 진정된 병해충 (12-23) */
  calmed?: string[];
  /** 이번 주에 새로 위험 단계에 든 병해충 (12-18, 리포트 "피해" 칸 판정용) */
  newOutbreaks: string[];
  pestText: string | null;
  /** 이번 주 바뀐 것 (화방별 기형과·열과 증가) */
  changes: string[];
  /** 온실에 들어가 직접 한 일과 그 효과 (12-21). 예전 저장본엔 없음 */
  handWork?: string[];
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

/** 이번 주 자동 관리: 엔진 기본 관리 + 관수 설정 */
export function autoCards(core: SeasonCore, weekIndex: number, plan: FarmPlan, sp: Setpoints): CardId[] {
  // 관수량 (12-17 고침): 엔진의 'water' 카드는 "물 더 주기"(흙 수분 +30). 전에는 보통도 매주 넣어 흙이 과습해짐
  // 적게 = 기본 관리(물 주기·곁순 따기 번갈아), 보통 = 기본 관리 + 흙이 마를 것 같은 주에만 더 줌(자동 관수), 많이 = 매주 더 줌
  // 곁순 따기는 설정(매주·2주마다·안 함)대로 (12-22). 엔진 기본 관리에서는 물 주기만 씀
  const week = seasonData(plan).weeks[weekIndex].week;
  const every = sp.pruneEvery ?? 2;
  const cards: CardId[] = basicCareCards(week).filter((c) => c !== 'prune');
  if (every === 1 || (every === 2 && week % 2 === 0)) cards.push('prune');
  const needsWater = core.growth.water < WATER_TOP_UP_BELOW;
  return !cards.includes('water') && (sp.waterPerDay >= 2 || (sp.waterPerDay === 1 && needsWater)) ? [...cards, 'water'] : cards;
}

/** 직접 한 일의 효과: 그 일을 뺀 같은 주와 견준 차이 (재생 화면 "직접 한 일") */
function handEffects(work: HandWork, auto: CardId[], withHand: GameState, without: GameState): string[] {
  const out: string[] = [];
  const diff: string[] = [];
  const cards = handCards(work);
  const did = (id: CardId) => cards.includes(id) && !auto.includes(id);
  if (work.water && !did('water')) out.push('물 주기 · 자동 관수도 준 주라 차이 없음');
  if (cards.includes('prune') && !did('prune')) out.push('잎·곁순 정리 · 설정대로 따는 주라 차이 없음');
  if (did('water') || did('prune')) {
    const a = without.growth, b = withHand.growth;
    if (did('water')) diff.push(`흙 수분 ${Math.round(a.water)} → ${Math.round(b.water)}`);
    const la = without.pest ? pestDamageSummary(without.pest).leafPct : 0, lb = withHand.pest ? pestDamageSummary(withHand.pest).leafPct : 0;
    if (Math.abs(la - lb) >= 0.1) diff.push(`병든 잎 ${la.toFixed(1)}% → ${lb.toFixed(1)}%`);
    if (Math.abs(b.vitality - a.vitality) >= 0.5) diff.push(`활력 ${Math.round(a.vitality)} → ${Math.round(b.vitality)}`);
    const crack = b.trusses.reduce((n, t, i) => n + t.cracked - a.trusses[i].cracked, 0) * 100;
    if (Math.abs(crack) >= 0.1) diff.push(`열과 ${crack > 0 ? '+' : '−'}${Math.abs(crack).toFixed(1)}%p`);
    for (const id of Object.keys(withHand.pest?.risk ?? {}) as RiskId[]) {
      const d = Math.round((withHand.pest.risk[id] ?? 0) - (without.pest.risk[id] ?? 0));
      if (Math.abs(d) >= 1) diff.push(`${RISK_NAME[id]} 위험 ${d > 0 ? '+' : '−'}${Math.abs(d)}`);
    }
    const names = [did('water') ? '물 주기' : '', did('prune') ? '잎·곁순 정리' : ''].filter(Boolean).join('·');
    out.push(`${names} · ${diff.join(' · ') || '이번 주엔 큰 차이 없음'}`);
  }
  if (work.fruit) out.push(`수확 · ${work.picked.join('·')}화방 ${work.fruit}개 직접 땀`);
  return out;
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
  /** 온실에 들어가 직접 한 일 (12-21) */
  work?: HandWork,
): { core: SeasonCore; result: WeekResult } {
  const { weeks, calendar } = seasonData(plan);
  const week = weeks[weekIndex];
  const myData: WeekData = { ...week, temp: my.temp, humidity: my.humidity, light: my.light ?? week.light, event: undefined };
  const auto = autoCards(core, weekIndex, plan, sp);
  const hand = handCards(work).filter((c) => !auto.includes(c));
  const base: CardId[] = pestPlan ? [...auto, pestPlan] : auto;

  const before = core.growth.trusses.map((t) => ({ m: t.malformed, c: t.cracked }));
  const outbreaksBefore = new Set(core.state.pest.outbreaks);
  // 위기 대응 효과는 simulateWeek가 이미 myData에 넣었으므로 applyWeek에는 다시 넘기지 않음
  const state = applyWeek(core.state, myData, [...base, ...hand]);
  const handWork = work ? handEffects(work, auto, state, hand.length ? applyWeek(core.state, myData, base) : state) : [];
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
      opex: weekOpex(plan, sp, my),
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
      // 지금 번지는 것, 위험 점수 높은 순 (화면은 맨 앞 것으로 방제를 물음)
      outbreaks: [...pest.outbreaks].sort((a, b) => pest.risk[b] - pest.risk[a]).map((id) => RISK_NAME[id]),
      outbreakIsPest: [...pest.outbreaks].sort((a, b) => pest.risk[b] - pest.risk[a]).map((id) => PEST_IDS.includes(id)),
      newOutbreaks: pest.outbreaks.filter((id) => !outbreaksBefore.has(id)).map((id) => RISK_NAME[id]),
      calmed: [...outbreaksBefore].filter((id) => !pest.outbreaks.includes(id)).map((id) => RISK_NAME[id]),
      pestText: pestAdviceText(state),
      changes,
      handWork,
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
  /** 이번 작기 운영비 합계·항목별 (난방 포함, 대응비 제외) */
  opexWon: number;
  opexParts: OpexPart[];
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
 * 수확량 = 화방 수(작기 달력) × 포기 수 × 포기당 화방 하나 수량(FARM_KG_PER_TRUSS = 농진청 현장 농가 출하 실측 0.268kg ÷ 농부 수준 게임 수확률 0.78) × 수확률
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
  const { calendar, weeks, weather } = seasonData(plan);
  const harvestMonth = Number((calendar.firstHarvestDate ?? calendar.harvestEndDate).slice(5, 7));
  const potential10a = potentialKgPer10a(plan);
  const kgPer10a = potential10a * (r.harvestPct / 100);
  const kg = (kgPer10a * area) / 1000;
  const pot = Math.max(1, r.potentialFruits);
  // 12-23 전 저장본(운영비 없는 주): 기본 설정값으로 그 주를 다시 계산해 채우고, 난방비만 저장된 값으로

  const opexSum = sumOpex(results.map((w, i) => {
    if (w.opex || !weeks[i]) return { opex: w.opex };
    const o = weekOpex(plan, DEFAULT_SETPOINTS, simulateWeek(weeks[i], i, plan, DEFAULT_SETPOINTS, weather));
    const parts = o.parts.map((p) => (p.key === 'heat' ? { ...p, won: w.heatWon } : p));
    return { opex: { ...o, parts, total: parts.reduce((t, p) => t + p.won, 0) } };
  }));
  return {
    harvestPct: Math.round(r.harvestPct),
    premiumPct: Math.round(r.premiumPct),
    kg: Math.round(kg),
    kgPer10a: Math.round(kgPer10a),
    potentialKgPer10a: Math.round(potential10a),
    heatWon: results.reduce((s, w) => s + w.heatWon, 0),
    otherWon: results.reduce((s, w) => s + w.choiceCost + w.pestCost, 0),
    opexWon: opexSum.total,
    opexParts: opexSum.parts,
    revenueWon: kg * priceOf(harvestMonth),
    lost: {
      cold: (r.lostBy.cold / pot) * 100,
      // 더위: 덜 맺힌 열매(열매 수 %) + 더워서 작아진 열매(무게 %, 12-23)
      heat: ((r.lostBy.heat + r.lostBy.warmNight) / pot) * 100 + r.heatSizeLossPct,
      crack: (r.lostBy.crack / pot) * 100,
    },
  };
}

export type { MyWeek };
export { simulateWeek };
