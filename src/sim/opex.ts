/**
 * 한 주 운영비 (12-23 사용자 "난방비 말고 전기·가스·물·비료 다 고려해야지 / 실제 드는 비용에도 적용")
 *
 * ① 에너지 — 그 주 설정값·날씨로 직접 계산
 *   - 난방: greenhouse.ts simulateWeek가 계산 (히트펌프 전기 또는 온풍기 등유)
 *   - 장비 전기: 소비전력(2025 스마트팜 ICT 기자재 단가집) × 가동 시간 × 농사용(을) 저압 65.9원/kWh(한전 2025-04-01)
 *       유동팬 200W·40평당 1대(단가집 시방서) — 앱은 1,000㎡당 8대 / 관수 펌프 2HP=1.5kW(관수관비기·양액공급기 관수펌프 2HP)
 *       단순 환경제어기 100W(단가집 부록3) / 천창·커튼·차광 개폐모터 200W·400W(단가집 FM200·FM400)
 *       CO2 발생기 등유연소식 10,000kcal/h·330W(단가집 DSHF-100)
 *     가동 시간은 게임 설정값: 유동팬·제어기 하루 24시간, 관수 하루 0.5/1/1.5시간(적게/보통/많이), 개폐모터는 움직인 날 하루 12분
 *   - 전기 기본요금: 계약전력 kW × 1,150원/월(농사용(을) 저압) → 주 몫. 히트펌프는 대당 입력 23kW(정격난방 70kW ÷ 효율 3, 게임 설정값)
 *   - CO2(가스): 낮에 천창이 거의 닫힌 시간(열림 30% 미만)에 켬. 연료 = 등유 8,740kcal/L·1,143원/L (난방과 같은 값)
 * ② 그 밖 경영비 — 2024 농산물소득조사 경영비(토경 976.8만·수경 2,437만/10a·년) × 항목 비중 ÷ 52주 × 면적
 *   비중은 농업기술길잡이 토마토 표 1-4(2016 반촉성 126호 하위·상위 20% 평균)
 *     비료(무기+유기) 10.2% · 제재료(비닐·유인줄·배지 등) 12.1% · 그 밖(모종·수리·고용 인건비 등) 27.5%
 *   광열동력비 18.4%는 ①로 직접 계산해서 뺌. 농약비 4.9%는 방제할 때(39,500원) 따로 내서 뺌.
 *   시설·농기계 상각비 26.8%는 처음 투자금으로 따로 셈해서 뺌.
 *   물값: 시설 토마토는 대부분 지하수라 물값 대신 펌프 전기로 들어감
 */
import { CROPS, units, type FarmPlan } from './farm-plan';
import { controlsOf, CURTAIN_OUT_BELOW, ELECTRIC_WON_KWH, isNightSlot, KEROSENE_KCAL_L, KEROSENE_WON_L, sumHeat, type MyWeek, type Setpoints } from './greenhouse';
import { rentAreaOf } from './rental';

/** 기자재 소비전력 kW (2025 ICT 기자재 단가집) */
const KW = { fan: 0.2, pump: 1.5, ctl: 0.1, ventMotor: 0.2, screenMotor: 0.4, co2: 0.33 };
/** 가동 시간 (게임 설정값) */
const PUMP_H = [0.5, 1, 1.5];
const MOTOR_H_PER_DAY = 0.2;
const HP_INPUT_KW = 23;
/** 농사용(을) 저압 기본요금 원/kW·월 */
const BASIC_WON_KW_MONTH = 1150;
const CO2_KCAL_H = 10_000;
/** 표 1-4 비중 */
export const COST_SHARE = { fert: 0.102, mat: 0.121, etc: 0.275 };

export type OpexPart = { key: OpexKey; label: string; won: number; note: string };
export type OpexKey = 'heat' | 'elec' | 'gas' | 'fert' | 'mat' | 'etc';
export type WeekOpex = { total: number; kwh: number; parts: OpexPart[] };

const areaOf = (plan: FarmPlan) => (plan.mode === 'rent' ? rentAreaOf(plan) : plan.area);

/** 계약전력 kW (기본요금용) */
function contractKw(plan: FarmPlan) {
  const c = controlsOf(plan), { u, vents, fans } = units({ ...plan, area: areaOf(plan) });
  const rent = plan.mode === 'rent';
  let kw = KW.ctl;
  if (rent || plan.equip.fan) kw += fans * KW.fan;
  if (c.irr) kw += KW.pump;
  if (c.vent) kw += vents * KW.ventMotor;
  if (c.curtain) kw += u * KW.screenMotor;
  if (c.shade) kw += u * KW.screenMotor;
  if (!rent && plan.equip.co2) kw += u * KW.co2;
  if (c.heaterKind === 'hp') kw += u * HP_INPUT_KW;
  return kw;
}

export function weekOpex(plan: FarmPlan, sp: Setpoints, my: MyWeek): WeekOpex {
  const c = controlsOf(plan);
  const area = areaOf(plan);
  const rent = plan.mode === 'rent';
  const { u, vents, fans } = units({ ...plan, area });
  const nFans = rent || plan.equip.fan ? fans : 0;
  const co2 = !rent && plan.equip.co2;

  // 장비 전기 (kWh)
  let kwh = KW.ctl * 168 + nFans * KW.fan * 168;
  if (c.irr) kwh += KW.pump * PUMP_H[sp.waterPerDay] * 7;
  let ventDays = 0, curtainDays = 0, shadeDays = 0, co2H = 0;
  for (let d = 0; d < 7; d++) {
    const s = my.vent.slice(d * 48, d * 48 + 48), sh = my.shade.slice(d * 48, d * 48 + 48);
    if (s.some((v) => v > 0)) ventDays++;
    if (sh.some(Boolean)) shadeDays++;
    if (c.curtain && sp.curtainAuto && my.outside.slice(d * 24, d * 24 + 24).some((t, h) => (h < 6 || h >= 18) && t < CURTAIN_OUT_BELOW)) curtainDays++;
  }
  if (co2) {
    for (let i = 0; i < my.vent.length; i++) if (!isNightSlot(i) && (my.solar[Math.floor(i / 2)] ?? 0) > 0 && my.vent[i] < 0.3) co2H += 0.5;
    kwh += u * KW.co2 * co2H;
  }
  if (c.vent) kwh += vents * KW.ventMotor * MOTOR_H_PER_DAY * ventDays;
  kwh += u * KW.screenMotor * MOTOR_H_PER_DAY * (curtainDays + shadeDays);
  const basic = (contractKw(plan) * BASIC_WON_KW_MONTH * 12) / 52;
  const elec = kwh * ELECTRIC_WON_KWH + basic;
  const gas = co2 ? ((u * CO2_KCAL_H * co2H) / KEROSENE_KCAL_L) * KEROSENE_WON_L : 0;

  // 그 밖 경영비 (소득조사 × 비중)
  const crop = CROPS[plan.crop];
  const opexYear = (plan.method === 'hydro' ? crop.hydro.opex : crop.soil.opex) * 10_000 * (area / 1000);
  const wk = (share: number) => (opexYear * share) / 52;

  const heat = sumHeat(my);
  const raw: OpexPart[] = [
    { key: 'heat', label: c.heaterKind === 'oil' ? '난방 (등유)' : '난방 (전기)', won: heat, note: '이번 주 날씨·난방 목표로 계산' },
    { key: 'elec', label: '장비 전기', won: elec, note: `팬·펌프·제어기·모터 ${Math.round(kwh)}kWh + 기본요금` },
    ...(co2 ? [{ key: 'gas' as const, label: 'CO2 연료 (등유)', won: gas, note: `낮에 창이 닫힌 ${Math.round(co2H)}시간` }] : []),
    { key: 'fert', label: plan.method === 'hydro' ? '비료·양액' : '비료', won: wk(COST_SHARE.fert), note: '농가 평균의 주 몫' },
    { key: 'mat', label: '자재 (비닐·유인줄 등)', won: wk(COST_SHARE.mat), note: '농가 평균의 주 몫' },
    { key: 'etc', label: '모종·수리·인건비 등', won: wk(COST_SHARE.etc), note: '농가 평균의 주 몫 · 물은 지하수 펌프 전기로' },
  ];
  const parts = raw.map((p) => ({ ...p, won: Math.round(p.won) }));
  return { total: parts.reduce((s, p) => s + p.won, 0), kwh, parts };
}

/** 여러 주 운영비를 항목별로 합침 */
export function sumOpex(list: { opex?: WeekOpex }[]) {
  const by = new Map<OpexKey, OpexPart>();
  let total = 0;
  for (const w of list) {
    if (!w.opex) continue;
    total += w.opex.total;
    for (const p of w.opex.parts) {
      const o = by.get(p.key);
      by.set(p.key, o ? { ...o, won: o.won + p.won } : { ...p });
    }
  }
  return { total, parts: [...by.values()] };
}
