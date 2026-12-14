/**
 * 설정값으로 돌아가는 내 온실 (담당: 최준원)
 *
 * 스마트팜 제어기는 설정값대로 난방·천창·커튼·관수를 알아서 함. 사용자는 매주 설정값만 정함.
 * 온실 안 기준 기록(WeekData, 30분 간격)에 설정값을 적용해 "내 온실" 온도를 만들고, 바깥 기온(지역 날씨)으로 난방비를 계산함.
 *
 * ⚠ 온실 안 기준 기록은 지금 임시로 기존 주 데이터(src/data)를 씀. 스마트팜코리아 작물별 데이터(담당: 박서우)가 오면 바꿈.
 *
 * 난방비 근거: 난방부하계수 비닐 1겹 5.7 kcal/㎡·h·℃(= 6.6 W), 유리 1겹 5.3 kcal(= 6.2 W), 보온커튼 열절감 60%
 * (농진청 시설원예 에너지절감 가이드북, 김동선·정용현 2017 재인용). 피복 면적 = 바닥 × 1.4, 히트펌프 효율 3은 게임 설정값,
 * 농사용 전기 65.9원/kWh.
 */
import { adjustEnvironment, type EventChoice, type EventKind, type WeekData } from '@/engine';

import type { FarmPlan } from './farm-plan';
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
};

/** 보온커튼이 닫히는 바깥 기온 (℃) */
export const CURTAIN_OUT_BELOW = 10;

export const DEFAULT_SETPOINTS: Setpoints = { heatNight: 13, ventDay: 25, waterPerDay: 1, curtainAuto: true };

/** 운영을 시작할 때 설정값: 난방기가 없는 장비면 밤 난방은 끔 */
export function setpointsFor(plan: FarmPlan): Setpoints {
  return controlsOf(plan).heater ? DEFAULT_SETPOINTS : { ...DEFAULT_SETPOINTS, heatNight: null };
}

export const SETPOINT_OPTIONS = {
  heatNight: [null, 10, 13, 15] as (number | null)[],
  ventDay: [22, 25, 28],
  waterPerDay: [0, 1, 2],
};

/** 30분 칸 하나 = 0.5시간 */
const SLOTS = 336;
const ELECTRIC_WON_KWH = 65.9;
const HEAT_PUMP_COP = 3;

export function isNightSlot(slot: number) {
  const hr = Math.floor(slot / 2) % 24;
  return hr >= 18 || hr < 7;
}

/** 장비 수준으로 쓸 수 있는 제어 */
export function controlsOf(plan: FarmPlan) {
  const rent = plan.mode === 'rent';
  return { heater: rent || plan.level >= 1, curtain: rent || plan.level >= 1 };
}

function heatLossW(plan: FarmPlan) {
  const area = plan.mode === 'rent' ? rentAreaOf(plan) : plan.area;
  return (plan.cover === 'glass' && plan.mode !== 'rent' ? 6.2 : 6.6) * area * 1.4;
}

export type MyWeek = {
  /** 내 온실 온도 (30분 칸 336개) */
  temp: (number | null)[];
  humidity: (number | null)[];
  /** 칸별 난방비(원) */
  heatWon: number[];
  /** 그 주 바깥 기온 (1시간 168개) */
  outside: number[];
  /** 그 주 일사 (MJ/㎡, 1시간 168개) */
  solar: number[];
};

/**
 * 설정값 + (있으면) 이슈 대응을 적용한 내 온실 한 주.
 * @param outsideAll 작기 전체 시간별 바깥 기온 (지역 날씨)
 * @param choice 이슈 대응. fromSlot 칸부터 적용
 */
export function simulateWeek(
  week: WeekData,
  weekIndex: number,
  plan: FarmPlan,
  sp: Setpoints,
  weather: { temp: number[]; solar: number[] },
  choice?: { choice: EventChoice; fromSlot: number },
): MyWeek {
  const ctl = controlsOf(plan);
  const h0 = weekIndex * 168;
  const outside = weather.temp.slice(h0, h0 + 168);
  const solar = weather.solar.slice(h0, h0 + 168);
  const lossW = heatLossW(plan);
  const temp: (number | null)[] = [];
  const heatWon: number[] = [];
  for (let i = 0; i < SLOTS; i++) {
    const raw = week.temp[i];
    const out = outside[Math.floor(i / 2)] ?? raw ?? 10;
    let t = raw;
    let cost = 0;
    if (t !== null) {
      // 보온커튼: 밤에 바깥이 10℃ 아래면 자동으로 닫힘 (화면 시안)
      const curtain = isNightSlot(i) && ctl.curtain && sp.curtainAuto && out < CURTAIN_OUT_BELOW;
      if (curtain && sp.heatNight === null) t = t + 1; // 커튼만 닫아도 밤 기온이 조금 덜 떨어짐 (게임 설정값)
      // 난방은 시각과 상관없이 설정 온도 아래로 내려가면 켜짐 (늦가을엔 해 뜬 직후가 가장 추움)
      if (ctl.heater && sp.heatNight !== null && t < sp.heatNight) {
        const kw = (lossW * Math.max(0, sp.heatNight - out) * (curtain ? 0.4 : 1)) / 1000;
        cost = (kw / HEAT_PUMP_COP) * ELECTRIC_WON_KWH * 0.5;
        t = sp.heatNight;
      } else if (!isNightSlot(i) && t > sp.ventDay) {
        t = Math.max(out + 2, sp.ventDay + (t - sp.ventDay) * 0.4);
      }
      t = Math.round(t * 10) / 10;
    }
    temp.push(t);
    heatWon.push(cost);
  }
  // 관수량: 보통보다 많이 주면 습도 +5%p, 적게 주면 −5%p (게임 설정값, 화면 시안)
  let humidity = week.humidity.map((h) => (h === null ? null : Math.max(0, Math.min(100, h + (sp.waterPerDay - 1) * 5))));
  if (choice) {
    const env = adjustEnvironment({ temp, humidity, light: week.light }, [], choice.choice);
    for (let i = choice.fromSlot; i < SLOTS; i++) temp[i] = env.temp[i];
    humidity = humidity.map((h, i) => (i >= choice.fromSlot ? env.humidity[i] : h));
  }
  return { temp, humidity, heatWon, outside, solar };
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
