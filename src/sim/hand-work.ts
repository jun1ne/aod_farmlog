/**
 * "내 온실 들어가 보기"에서 직접 한 일과, 그 화면에 보여 줄 온실 모습 (담당: 최준원, 12-21)
 *
 * 한 주에 한 일을 모아 두었다가 1주 재생이 끝날 때 runWeek가 엔진에 넣음. 몇 번을 하든 한 주에 한 번으로 침.
 * - 물 주기 → 엔진 'water'(흙 수분 +30, 마른 흙·젖은 흙에 주면 열과), 병든 잎·곁순 자르기 → 엔진 'prune'(곁순 정리 + 병든 잎 걷기)
 * - 자동 관리(basicCareCards·관수 설정)가 이미 하는 주에는 차이가 없음
 * - 열매 따기는 기록만 남김. 엔진은 익은 날 자동으로 수확 처리하고, 늦게 딸 때의 손해는 아직 국내 근거를 찾지 못함
 */
import { GROWTH_RULES, pestDamageSummary, RISK_NAME, type CardId, type RiskId } from '@/engine';
import { PLANT_RATE } from '@/engine/pest';

import type { FarmPlan } from './farm-plan';
import { addDays, controlsOf, CURTAIN_OUT_BELOW, md, simulateWeek, type Setpoints } from './greenhouse';
import { autoCards, CAUTION, PEST_IDS, seasonData, trussViews, type SeasonCore } from './season';

export type HandWork = {
  /** 물 준 횟수 · 자른 곁순 · 자른 병든 잎 · 딴 열매 */
  water: number;
  shoot: number;
  leaf: number;
  fruit: number;
  /** 열매를 딴 화방 번호 */
  picked: number[];
  /** 3D 장면에서 없앤 부품 번호·물 준 두둑 (나갔다 와도 그대로 보이게) */
  gone: number[];
  wetBeds: number[];
};

export const NO_WORK: HandWork = { water: 0, shoot: 0, leaf: 0, fruit: 0, picked: [], gone: [], wetBeds: [] };

/** 직접 한 일 → 엔진 카드 */
export function handCards(w: HandWork | null | undefined): CardId[] {
  const out: CardId[] = [];
  if (w?.water) out.push('water');
  if (w && w.shoot + w.leaf > 0) out.push('prune');
  return out;
}

/** 한 줄 요약. 한 일이 없으면 빈 글 */
export function workText(w: HandWork) {
  return [
    w.water ? '물 주기' : '',
    w.leaf ? `병든 잎 ${w.leaf}장` : '',
    w.shoot ? `곁순 ${w.shoot}개` : '',
    w.fruit ? `수확 ${w.fruit}개` : '',
  ].filter(Boolean).join(' · ');
}

/** 화면에 달린 열매 한 화방 */
export type InsideTruss = {
  no: number;
  /** ripe = 이번 주에 익어서 딸 수 있음 */
  state: 'ripe' | 'turning' | 'green';
  /** 열매 크기 0.4~1 */
  size: number;
  /** 익는 날 "10/3" (작기 안에 못 익으면 null) */
  ripeOn: string | null;
  /** 달린 열매 수 (화방당 5개 × 착과율) · 기형과·열과 비율 0~1 */
  fruits: number;
  malformed: number;
  cracked: number;
};

/** 병해충 하나와 그 피해 정도(%) */
export type InsideHarm = { id: RiskId; name: string; pct: number };

export type InsideClimate = {
  inT: number; hum: number; outT: number; vent: number; curtain: number;
  /** 지금 설정이면 자동 관리가 이번 주에 물을 주는지 */
  autoWater: boolean;
};

export type InsideView = {
  /** 아래(먼저 핀 것)부터 */
  trusses: InsideTruss[];
  flowering: boolean;
  /** 키 0.3~1 */
  height: number;
  /** 전체 잎 중 병든 잎 비율(%) — 병해충별(엔진 잎 피해 leafBy), 큰 순 */
  sickPct: number;
  leafHarm: InsideHarm[];
  /** 포기째 걸린 병(시듦·바이러스) — 엔진 포기 피해 plantBy, 전체 포기 중 % */
  plantHarm: InsideHarm[];
  /** 눈에 보일 만큼 늘어난 해충 (위험 주의 40 이상 또는 발생) */
  bugs: InsideHarm[];
  /** 활력 0~100, 수확이 시작돼 아랫잎을 걷어 낸 포기인지 */
  vitality: number;
  stripped: boolean;
  /** 곁순을 안 딴 주 수 */
  suckerWeeks: number;
  /** 주 시작 흙 수분, 이번 주 물을 주면 되는 값 */
  soil: number;
  soilAfter: number;
  soilDry: number;
  soilWet: number;
  /** 자동 관리가 이번 주에 이미 곁순·잎을 정리하는지 */
  autoPrune: boolean;
  has: { vent: boolean; curtain: boolean; irr: boolean; complex: boolean };
};

/** 화면에 그릴 화방은 아래부터 이만큼 */
const MAX_TRUSSES = 5;

export function insideView(plan: FarmPlan, core: SeasonCore, weekIndex: number, sp: Setpoints): InsideView {
  const { weeks } = seasonData(plan);
  const start = weeks[weekIndex].startDate, end = addDays(start, 6);
  const live = trussViews(core.growth, start).filter((t) => !(t.harvestDate && t.harvestDate < start));
  const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;
  const trusses = live
    .filter((t) => t.state === '초록 열매' || t.state === '익는 중' || t.state === '수확' || (t.harvestDate !== null && t.harvestDate <= end && t.flowerDate < start))
    .slice(0, MAX_TRUSSES)
    .map((t): InsideTruss => ({
      no: t.no,
      state: t.harvestDate && t.harvestDate <= end ? 'ripe' : t.state === '익는 중' ? 'turning' : 'green',
      size: Math.min(1, 0.4 + 0.6 * (days(t.flowerDate, start) / (t.harvestDate ? Math.max(1, days(t.flowerDate, t.harvestDate) - 10) : 50))),
      ripeOn: t.harvestDate ? md(t.harvestDate) : null,
      fruits: Math.max(1, Math.round(GROWTH_RULES.fruitsPerTruss * core.growth.trusses[t.no - 1].setRate)),
      malformed: t.malformed,
      cracked: t.cracked,
    }));
  const pest = core.state.pest;
  const harm = (by: Partial<Record<RiskId, number>> | undefined) =>
    (Object.entries(by ?? {}) as [RiskId, number][]).filter(([, v]) => v >= 0.1).sort((a, b) => b[1] - a[1]).map(([id, pct]) => ({ id, name: RISK_NAME[id], pct }));
  // 키: 꽃이 핀(필) 화방 수만큼 자람. 화방 하나에 약 0.27m(잎 3장 사이), 2m에서 줄 내림 (그림용 게임 설정값)
  const opened = trussViews(core.growth, start).filter((t) => t.state !== '아직').length;
  const soil = Math.round(core.growth.water);
  return {
    trusses,
    flowering: live.some((t) => t.state === '꽃 · 착과' || t.state === '꽃눈'),
    height: Math.min(2, 0.45 + 0.27 * opened),
    sickPct: pest ? pestDamageSummary(pest).leafPct : 0,
    leafHarm: harm(pest?.damage.leafBy),
    plantHarm: harm(pest?.damage.plantBy).filter((h) => PLANT_RATE[h.id]),
    bugs: PEST_IDS.filter((id) => pest && (pest.risk[id] >= CAUTION || pest.outbreaks.includes(id))).map((id) => ({ id, name: RISK_NAME[id], pct: pest.risk[id] })),
    vitality: core.growth.vitality,
    stripped: live.length < trussViews(core.growth, start).length,
    suckerWeeks: core.growth.suckerWeeks,
    soil,
    soilAfter: Math.min(100, soil + GROWTH_RULES.waterAdd),
    soilDry: GROWTH_RULES.dryBelow,
    soilWet: GROWTH_RULES.wetAbove,
    autoPrune: autoCards(core, weekIndex, plan, sp).includes('prune'),
    has: controlsOf(plan),
  };
}

/** 이번 주 첫날 낮 1시·밤 3시의 내 온실 (설정값을 바꾸면 다시 계산) */
export function insideClimate(plan: FarmPlan, core: SeasonCore, weekIndex: number, sp: Setpoints, night: boolean): InsideClimate {
  const { weeks, weather } = seasonData(plan);
  const my = simulateWeek(weeks[weekIndex], weekIndex, plan, sp, weather);
  const h = night ? 3 : 13, slot = h * 2;
  return {
    inT: my.temp[slot] ?? 0,
    hum: my.humidity[slot] ?? 0,
    outT: my.outside[h] ?? 0,
    vent: my.vent[slot] ?? 0,
    curtain: night && controlsOf(plan).curtain && sp.curtainAuto && my.outside[h] < CURTAIN_OUT_BELOW ? 1 : 0,
    autoWater: autoCards(core, weekIndex, plan, sp).includes('water'),
  };
}
