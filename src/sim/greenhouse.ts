/**
 * 설정값으로 돌아가는 내 온실 (담당: 최준원)
 *
 * 스마트팜 제어기는 설정값대로 난방·천창·커튼·관수를 알아서 함. 사용자는 매주 설정값만 정함.
 * 온실 안 기준 기록(농진청 대표 농가, 1시간 값을 30분 칸 둘에 넣은 WeekData)에 설정값을 적용해 "내 온실" 온도를 만들고,
 * 같은 농가의 바깥 센서 기온으로 난방비를 계산함 (12-15, 서우님 요청 5~7).
 *
 * 밤 온도: 농가 기록은 이미 난방한 온도라서 난방 없는 온도 = min(농가 기록, 바깥 + 1℃)(house.ts UNHEATED_NIGHT_OFFSET),
 * 커튼만 닫히면 +1℃(CURTAIN_ONLY_NIGHT_GAIN), 내 온실 = max(난방 없는 온도, 내 목표).
 * 난방비: house.ts heatLossKcalPerHour — 난방부하계수(HEAT_LOSS_KCAL, 피복·커튼 종류별, 농사로 표) × 피복 면적(coverRatio) × 온도차.
 * 단동은 house.ts singleSpanAdjust로 연동 기록을 보정. 히트펌프 효율 3은 게임 설정값, 농사용 전기 65.9원/kWh.
 * 온풍기(등유): 등유 총발열량 8,740 kcal/L (에너지법 시행규칙 별표 에너지열량 환산기준), 면세 실내등유 1,143원/L
 * (오피넷 면세유 평균판매가격 2025년 연간 · 경기), 온풍기 효율 85%는 게임 설정값.
 *
 * 설계에서 사지 않은 장비는 쓸 수 없음 (12-14 결정): 천창 없으면 환기 안 됨, 관수 장비 없으면 손으로 보통만큼,
 * 보온커튼·난방기 없으면 커튼·난방 안 됨. 복합 제어기는 햇빛이 강하면 환기 온도보다 3℃ 먼저 천창을 엶 (게임 설정값).
 */
import { adjustEnvironment, type EventChoice, type EventKind, type WeekData } from '@/engine';

import { isNightHour } from '@/engine/day-night';
import { CURTAIN_ONLY_NIGHT_GAIN, heatLossKcalPerHour, singleSpanAdjust, UNHEATED_NIGHT_OFFSET, type Curtain } from '@/engine/house';

import type { FarmPlan, HeaterKind } from './farm-plan';
import { rentAreaOf } from './rental';

export type Setpoints = {
  /** 밤 난방 온도 ℃. null = 난방 안 함 */
  heatNight: number | null;
  /** 낮 환기 시작 온도 ℃ */
  ventDay: number;
  /** 관수량 0 적게 · 1 보통 · 2 많이 */
  waterPerDay: number;
  /** 밤에 바깥이 10℃ 아래면 보온커튼 자동으로 닫기 */
  curtainAuto: boolean;
  /** 낮에 온실이 이 온도(℃)보다 더우면 차광 스크린 자동으로 침. null = 안 씀 (12-18) */
  shadeAbove: number | null;
  /** 곁순 따기(손일, 12-22): 1 매주 · 2 2주마다(짝수 주, 예전 자동 관리와 같음) · 0 안 함. 온실에 들어가 직접 따면 그 주는 딴 것으로 침 */
  pruneEvery: number;
};

/** 보온커튼이 닫히는 바깥 기온 (℃) */
export const CURTAIN_OUT_BELOW = 10;
/**
 * 보온커튼을 닫은 칸의 습도 상승 (%p, 12-22 사용자 피드백 "켜면 리스크가 없어 무조건 켜게 됨").
 * 커튼을 닫으면 위쪽 공기와 섞이지 않고 환기가 막혀 밤 습도가 오르고 결로·잿빛곰팡이병이 늘어남(농사로 보온커튼 관리).
 * 오르는 양은 게임 설정값
 */
export const CURTAIN_HUMID_UP = 4;

export const DEFAULT_SETPOINTS: Setpoints = { heatNight: 13, ventDay: 25, waterPerDay: 1, curtainAuto: true, shadeAbove: 28, pruneEvery: 2 };

/**
 * 차광 스크린 (12-18). 닫힌 칸은 엔진 차광 카드와 같은 값: 30℃ 이상 −4℃, 25℃ 이상 −2℃, 그 아래 −1℃, 빛 절반.
 * 근거: 농진청 — 차광막으로 온실 온도 최대 4℃ 낮춤(외부 차광 최대 6℃), 차광률 50% 스크린+환기 −1.7℃.
 * 바깥보다 낮게는 못 내림. 해가 있을 때(일사 > 0)만 침
 */
const SHADE = { coolHot: 4, coolWarm: 2, coolMild: 1, lightKeep: 0.5 };

/** 운영을 시작할 때 설정값: 보온커튼이 없으면 커튼 자동 끔 */
export function setpointsFor(plan: FarmPlan): Setpoints {
  return fitSetpoints(plan, DEFAULT_SETPOINTS);
}

/** 없는 장비의 설정은 끄거나 보통으로 */
export function fitSetpoints(plan: FarmPlan, sp: Setpoints): Setpoints {
  const c = controlsOf(plan);
  return {
    ...sp,
    // 12-15: 밤 난방 '끔'을 뺌 (10/13/15℃만). 예전 저장의 끔은 10℃로
    heatNight: sp.heatNight ?? 10,
    curtainAuto: c.curtain ? sp.curtainAuto : false,
    waterPerDay: c.irr ? sp.waterPerDay : 1,
    // 예전 저장본엔 없음 → 기본값
    shadeAbove: sp.shadeAbove === undefined ? DEFAULT_SETPOINTS.shadeAbove : sp.shadeAbove,
    pruneEvery: sp.pruneEvery ?? DEFAULT_SETPOINTS.pruneEvery,
  };
}

export const SETPOINT_OPTIONS = {
  heatNight: [10, 13, 15] as (number | null)[],
  ventDay: [22, 25, 28],
  waterPerDay: [0, 1, 2],
  shadeAbove: [null, 28, 30] as (number | null)[],
  pruneEvery: [1, 2, 0],
};

/** 30분 칸 하나 = 0.5시간 */
const SLOTS = 336;
export const ELECTRIC_WON_KWH = 65.9;
const HEAT_PUMP_COP = 3;
export const KEROSENE_KCAL_L = 8740;
export const KEROSENE_WON_L = 1143;
const OIL_HEATER_EFF = 0.85;
/** 복합 제어기: 바깥 일사가 이 값(MJ/㎡·h, 약 560 W/㎡) 이상이면 미리 환기 (게임 설정값) */
const STRONG_SUN_MJ = 2;
const EARLY_VENT_C = 3;

/** 밤 = 18~6시 (12-22: 18~7시 → 생육·병해충과 같게, `src/engine/day-night.ts`) */
export function isNightSlot(slot: number) {
  return isNightHour(Math.floor(slot / 2));
}

/** 산 장비로 쓸 수 있는 제어 (임대형은 다 갖춘 온실 · 커튼 1층으로 봄) */
export function controlsOf(plan: FarmPlan) {
  if (plan.mode === 'rent') return { vent: true, irr: true, curtain: true, curtainKind: 'pe1' as Curtain, heater: true, heaterKind: 'hp' as HeaterKind, complex: false, shade: false };
  const b = plan.bought ?? [];
  const has = (k: 'vent' | 'irr' | 'shade') => plan.equip[k] || b.includes(k);
  const curtainKind: Curtain = plan.curtain !== 'none' ? plan.curtain : b.includes('curtain') ? 'pe1' : 'none';
  const heaterKind: HeaterKind = plan.heat === 'hp' ? 'hp' : plan.heat === 'oil' || b.includes('oil') ? 'oil' : 'none';
  return { vent: has('vent'), irr: has('irr'), curtain: curtainKind !== 'none', curtainKind, heater: heaterKind !== 'none', heaterKind, complex: plan.ctl === 'complex', shade: has('shade') };
}

/** 난방기 이름 (재생 기록·배지) */
export const heaterName = (plan: FarmPlan) => (controlsOf(plan).heaterKind === 'oil' ? '온풍기' : '히트펌프');

/** 난방비 계산에 넣는 온실 (임대형은 비닐 연동) */
function houseOf(plan: FarmPlan) {
  const rent = plan.mode === 'rent';
  return {
    structure: rent ? ('multi' as const) : plan.structure,
    cover: rent ? ('vinyl' as const) : plan.cover,
    areaM2: rent ? rentAreaOf(plan) : plan.area,
  };
}

export type MyWeek = {
  /** 내 온실 온도 (30분 칸 336개) */
  temp: (number | null)[];
  humidity: (number | null)[];
  /** 칸별 난방비(원) */
  heatWon: number[];
  /** 그 주 바깥 기온 (1시간 168개, 농가 바깥 센서) */
  outside: number[];
  /** 그 주 일사 (MJ/㎡, 1시간 168개) */
  solar: number[];
  /** 칸별 천창 열림 (0~1) */
  vent: number[];
  /** 칸별: 복합 제어기가 햇빛 때문에 미리 연 칸 */
  early: boolean[];
  /** 칸별 광량 (차광 스크린을 친 칸은 줄어듦) */
  light: (number | null)[];
  /** 칸별: 차광 스크린이 닫힌 칸 */
  shade: boolean[];
};

/**
 * 설정값 + (있으면) 이슈 대응을 적용한 내 온실 한 주.
 * @param weather 작기 첫 주부터 시간별 바깥 기온·일사 (농가 바깥 센서)
 * @param choice 이슈 대응. fromSlot 칸부터 적용
 */
export function simulateWeek(
  week: WeekData,
  weekIndex: number,
  plan: FarmPlan,
  sp: Setpoints,
  weather: { temp: (number | null)[]; solar: (number | null)[] },
  choice?: { choice: EventChoice; fromSlot: number },
): MyWeek {
  const ctl = controlsOf(plan);
  const house = houseOf(plan);
  const single = house.structure === 'single';
  const h0 = weekIndex * 168;
  const solar = weather.solar.slice(h0, h0 + 168).map((v) => v ?? 0);
  const outside = weather.temp.slice(h0, h0 + 168).map((v, i) => v ?? week.temp[i * 2] ?? 10);
  const target = sp.heatNight;
  const temp: (number | null)[] = [];
  const humidity: (number | null)[] = [];
  const heatWon: number[] = [];
  const vent: number[] = [];
  const early: boolean[] = [];
  const light: (number | null)[] = [];
  const shade: boolean[] = [];
  const water = ctl.irr ? sp.waterPerDay : 1;
  for (let i = 0; i < SLOTS; i++) {
    const hr = Math.floor(i / 2);
    const out = outside[hr];
    const night = isNightSlot(i);
    let t = week.temp[i];
    let h = week.humidity[i];
    let cost = 0, open = 0, pre = false, shut = false;
    let l = week.light[i] ?? null;
    if (t !== null && single) ({ temp: t, humidity: h } = singleSpanAdjust(t, h, !night));
    // 관수량: 보통보다 많이 주면 습도 +5%p, 적게 주면 −5%p (게임 설정값, 화면 시안)
    if (h !== null) h = Math.max(0, Math.min(100, h + (water - 1) * 5));
    if (t !== null) {
      // 보온커튼: 밤에 바깥이 10℃ 아래면 자동으로 닫힘 (화면 시안)
      const curtain = night && ctl.curtain && sp.curtainAuto && out < CURTAIN_OUT_BELOW;
      if (curtain && h !== null) h = Math.min(100, h + CURTAIN_HUMID_UP);
      if (night) {
        // 농가 기록은 난방한 온도 → 난방 없는 온도로 되돌린 뒤 내 목표까지 데움
        t = Math.min(t, out + UNHEATED_NIGHT_OFFSET) + (curtain ? CURTAIN_ONLY_NIGHT_GAIN : 0);
      }
      // 난방은 시각과 상관없이 설정 온도 아래로 내려가면 켜짐 (늦가을엔 해 뜬 직후가 가장 추움)
      if (ctl.heater && target !== null && t < target) {
        // 바깥이 목표보다 따뜻한데 안이 목표 아래인 밤(맑은 밤 비닐이 하늘로 열을 잃음)은 바깥 대신 난방 안 한 안 온도로 (12-23 결정, 이전엔 0원)
        const ref = out >= target ? t : out;
        const kcal = heatLossKcalPerHour({ ...house, curtain: curtain ? ctl.curtainKind : 'none' }, target, ref) * 0.5;
        cost = ctl.heaterKind === 'oil'
          ? (kcal / (KEROSENE_KCAL_L * OIL_HEATER_EFF)) * KEROSENE_WON_L
          : (kcal / 860 / HEAT_PUMP_COP) * ELECTRIC_WON_KWH;
        t = target;
      } else if (ctl.vent && !night) {
        // 복합 제어기: 햇빛이 강하면 환기 온도보다 먼저 엶
        const sunny = ctl.complex && solar[hr] >= STRONG_SUN_MJ;
        const at = sunny ? sp.ventDay - EARLY_VENT_C : sp.ventDay;
        if (t > at) {
          pre = sunny && t <= sp.ventDay;
          open = Math.min(1, 0.3 + (t - at) / 6);
          // 환기로는 바깥 + 2℃ 아래로 못 내림. 단, 실제 농부 기록(이미 환기한 온실)보다 덥게 만들지는 않음 (12-15 고침: 바깥이 더운 날 기록보다 최대 4℃ 높아지던 문제)
          t = Math.min(t, Math.max(out + 2, at + (t - at) * 0.4));
        }
      }
      if (ctl.shade && sp.shadeAbove !== null && !night && solar[hr] > 0 && t > sp.shadeAbove) {
        shut = true;
        const cool = t >= 30 ? SHADE.coolHot : t >= 25 ? SHADE.coolWarm : SHADE.coolMild;
        t = Math.max(t - cool, Math.min(t, out));
        if (l !== null) l *= SHADE.lightKeep;
      }
      t = Math.round(t * 10) / 10;
    }
    temp.push(t);
    humidity.push(h);
    heatWon.push(cost);
    vent.push(open);
    early.push(pre);
    light.push(l);
    shade.push(shut);
  }
  if (choice) {
    const env = adjustEnvironment({ temp, humidity, light: week.light }, [], choice.choice);
    for (let i = choice.fromSlot; i < SLOTS; i++) {
      temp[i] = env.temp[i];
      humidity[i] = env.humidity[i];
    }
  }
  return { temp, humidity, heatWon, outside, solar, vent, early, light, shade };
}

/** 그 주에 처음 생기는 이슈 (재생을 멈출 곳) */
export function findIssue(my: MyWeek): { kind: EventKind; slot: number; title: string; detail: string } | null {
  let humidRun = 0;
  for (let i = 0; i < SLOTS; i++) {
    const t = my.temp[i];
    if (t !== null && isNightSlot(i) && t <= 10) {
      return { kind: 'cold', slot: i, title: '밤 저온', detail: `내 온실이 ${t}℃까지 내려가고 있어요. 10℃ 아래에서는 토마토 생육이 멈추고 기형과가 늘어요.` };
    }
    if (t !== null && !isNightSlot(i) && t >= 32) {
      return { kind: 'heat', slot: i, title: '한낮 고온', detail: `환기를 해도 ${t}℃까지 올라가요. 30℃가 넘으면 꽃가루가 약해져 열매가 덜 맺혀요.` };
    }
    const h = my.humidity[i];
    humidRun = h !== null && h >= 95 ? humidRun + 1 : 0;
    if (humidRun >= 8) {
      return { kind: 'humid', slot: i, title: '다습', detail: '습도 95% 이상이 4시간째 이어져요. 잿빛곰팡이병 같은 병이 퍼지기 좋은 조건이에요.' };
    }
  }
  return null;
}

export function sumHeat(my: MyWeek, uptoSlot = SLOTS - 1) {
  let s = 0;
  for (let i = 0; i <= uptoSlot; i++) s += my.heatWon[i];
  return s;
}

/** 날짜 더하기 (YYYY-MM-DD) */
export function addDays(date: string, n: number) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** "3/23" */
export function md(date: string) {
  return `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
}
