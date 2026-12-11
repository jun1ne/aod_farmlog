/**
 * 지역 선택과 지역 날씨 (담당: 협의 중 — 우선 최준원이 연결)
 *
 * 날씨 = 기상청 지상(종관, ASOS) 시간자료. scripts/weather/make-weather.mjs가 src/data/weather/{지역}.json을 만듦.
 * 지금은 파주만 있음. 다른 지역은 기상청 시간자료 API 활용신청 뒤 같은 스크립트로 추가하고 아래 표에 import를 더함.
 */
import paju from '@/data/weather/paju.json';

export type RegionWeather = {
  id: string;
  name: string;
  station: number;
  source: string;
  series: Record<string, { start: string; temp: number[]; humidity: number[]; solar: number[] }>;
};

export type Region = { id: string; name: string; station: number; ready: boolean };

export const REGIONS: Region[] = [
  { id: 'paju', name: '경기 파주', station: 99, ready: true },
  { id: 'suwon', name: '경기 수원', station: 119, ready: false },
  { id: 'daejeon', name: '대전', station: 133, ready: false },
  { id: 'gwangju', name: '광주', station: 156, ready: false },
  { id: 'daegu', name: '대구', station: 143, ready: false },
];

const WEATHER: Partial<Record<string, RegionWeather>> = {
  paju: paju as RegionWeather,
};

export function regionOf(id: string) {
  return REGIONS.find((r) => r.id === id) ?? REGIONS[0];
}

/** 지역·작기의 시간별 바깥 날씨. 없으면 파주로 대신함 */
export function weatherOf(regionId: string, seasonKey: string) {
  const w = WEATHER[regionId] ?? WEATHER.paju!;
  const s = w.series[seasonKey] ?? w.series['2025_spring'];
  return { region: w, ...s };
}
