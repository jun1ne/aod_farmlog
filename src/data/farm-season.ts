/**
 * 창업 시뮬레이터의 지역 데이터 (담당: 박서우, 12-15)
 *
 * 지역(대표 농가 4곳)과 작형을 고르면 그 농가의 실제 1시간 기록(src/data/farms/*.json)을
 * 엔진이 읽는 주 단위 WeekData와 바깥 날씨로 바꿔 줌. 예전 파주 온실 기록(loadWeeks)은 이전 게임 화면만 씀.
 *
 * - 1시간 → 30분 칸: 엔진(생육·병해충·카드 효과)은 30분 칸(한 주 336칸) 기준이라, 1시간 값을 30분 두 칸에 그대로 넣음.
 *   새 값을 만들지 않고 "몇 시간 동안 몇 ℃였나"가 그대로 유지됨(판정 시간·평균이 원본 1시간 값과 같음).
 *   생육 로직을 1시간 기준으로 다시 만들 때 이 변환을 뺌.
 * - 주는 정식일 0시부터 7일씩. 7일이 안 되는 마지막 며칠은 뺌.
 * - 단동: 농가 기록은 모두 비닐 연동이라 단동은 house.ts SINGLE_SPAN 보정(낮 +0.75·밤 −0.75℃, 습도 −4%p)을 적용.
 * - 빛: 농가 기록에 온실 안 광량이 없어 바깥 일사로 추정. 바깥 PPFD = 일사(W/㎡) × 0.47(광합성 유효 비율) × 4.57(μmol/J),
 *   여기에 피복 투과율 0.7(게임 설정값 — 출처 확인 전)을 곱함. 단위는 파주 데이터와 같은 μmol/㎡/s지만 크기는 실제 온실 수준이라
 *   파주 센서 기준으로 정한 생육 "빛 부족" 기준(lowLightDli 1)에는 거의 걸리지 않음 → 생육 로직을 다시 만들 때 함께 정함.
 *   병해충의 흐린 날 판정은 최근 28일과 비교하는 상대값이라 그대로 쓸 수 있음.
 */
import type { WeekData } from '@/engine';
import { singleSpanAdjust } from '@/engine/house';

import { FARM_DATA, FARM_ORDER, type FarmCrop, type FarmRegionId } from './farms';

/** 광합성 유효 복사 비율 × 단위 환산 (μmol/J) */
const PAR_PER_W = 0.47 * 4.57;
/** 피복 투과율 (게임 설정값, 출처 확인 전) */
const COVER_TRANSMITTANCE = 0.7;

export type FarmSeasonOption = {
  /** plan.season 값: 상반기·봄~가을 'spring' / 하반기 'autumn' / 1년 장기재배 'long' */
  id: string;
  /** 화면 이름 (농가 작기 이름) */
  name: string;
  /** "7/31 정식 ~ 6/25" */
  note: string;
  cropIndex: number;
};

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const SEASON_ID: Record<string, string> = { 상반기: 'spring', 하반기: 'autumn', 장기재배: 'long', '봄~가을': 'spring' };

export function isFarmRegion(id: string): id is FarmRegionId {
  return (FARM_ORDER as string[]).includes(id);
}

/** 그 지역 농가의 작형(작기) 고르기 목록. 광주는 하반기·상반기 두 가지, 나머지는 한 가지 */
export function farmSeasons(regionId: string): FarmSeasonOption[] {
  const farm = FARM_DATA[isFarmRegion(regionId) ? regionId : FARM_ORDER[0]];
  // 기록 순서 그대로 (광주: 2023 하반기 → 2024 상반기)
  return farm.crops.map((c, i) => ({ id: SEASON_ID[c.label] ?? `crop${i}`, name: c.label, note: `${md(c.plant)} 정식 ~ ${md(c.to)}`, cropIndex: i }));
}

export type FarmSeason = {
  region: FarmRegionId;
  crop: FarmCrop;
  /** 정식일부터 7일씩 자른 주 데이터 (30분 칸 336개) */
  weeks: WeekData[];
  /** weeks와 같은 시각부터 1시간 간격 바깥 기온·일사(MJ/㎡) */
  weather: { start: string; temp: number[]; solar: number[] };
};

const cache = new Map<string, FarmSeason>();

/** 지역·작형·온실 구조에 맞는 농가 기록. 없는 작형이면 그 지역 첫 작형 */
export function farmSeason(regionId: string, seasonId: string, structure: 'multi' | 'single'): FarmSeason {
  const region = isFarmRegion(regionId) ? regionId : FARM_ORDER[0];
  const options = farmSeasons(region);
  const opt = options.find((o) => o.id === seasonId) ?? options[0];
  const key = `${region}|${opt.cropIndex}|${structure}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const farm = FARM_DATA[region];
  const crop = farm.crops[opt.cropIndex];
  const h0 = crop.hourFrom;
  const nWeeks = Math.floor((crop.hourTo - crop.hourFrom + 1) / 168);
  const tIn = farm.inside.temp, hIn = farm.inside.humidity, co2 = farm.inside.co2;
  const tOut = farm.outside.temp, sol = farm.outside.solar;

  const weeks: WeekData[] = [];
  for (let w = 0; w < nWeeks; w++) {
    const temp: (number | null)[] = [], humidity: (number | null)[] = [], c: (number | null)[] = [], light: (number | null)[] = [];
    for (let s = 0; s < 336; s++) {
      const h = h0 + w * 168 + Math.floor(s / 2);
      let t = tIn[h], hu = hIn[h];
      if (structure === 'single' && t !== null) ({ temp: t, humidity: hu } = singleSpanAdjust(t, hu, (sol[h] ?? 0) > 0));
      temp.push(t === null ? null : Math.round(t * 10) / 10);
      humidity.push(hu === null ? null : Math.round(hu * 10) / 10);
      c.push(co2[h]);
      // 일사 MJ/㎡(1시간 합) ÷ 0.0036 = 평균 W/㎡
      light.push(sol[h] === null ? null : Math.round((sol[h]! / 0.0036) * PAR_PER_W * COVER_TRANSMITTANCE * 10) / 10);
    }
    weeks.push({ week: w + 1, startDate: addDays(crop.from, w * 7), temp, humidity, co2: c, light });
  }

  // 바깥은 빈 칸이 없지만(작기 안) 혹시 있으면 바로 앞 값으로
  const temp: number[] = [], solar: number[] = [];
  for (let h = h0; h < h0 + nWeeks * 168; h++) {
    temp.push(tOut[h] ?? temp.at(-1) ?? 10);
    solar.push(sol[h] ?? 0);
  }
  const out: FarmSeason = { region, crop, weeks, weather: { start: crop.from, temp, solar } };
  cache.set(key, out);
  return out;
}

function addDays(date: string, n: number) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
