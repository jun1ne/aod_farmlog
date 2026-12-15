/**
 * 지역과 그 지역 대표 농가 기록 (담당: 최준원 연결, 데이터 담당: 박서우)
 *
 * 12-15: 파주 기록·기상청 파일 대신 농촌진흥청 스마트팜 현장 농가 대표 4곳(src/data/farms.ts, FARM_DATA)을 씀.
 * 1시간 간격 온실 안(온도·습도·CO2)과 바깥(기온·일사)이 같이 들어 있어서 바깥 날씨도 여기서 꺼냄.
 * 작형 대신 그 농가의 실제 작기(crops[])대로 진행 — 광주는 두 작기, 철원은 겨울 휴작.
 */
import { FARM_DATA, FARM_ORDER, type FarmCrop, type FarmData, type FarmRegionId } from '@/data/farms';

export type Region = { id: FarmRegionId; name: string; ready: boolean };

export const REGIONS: Region[] = FARM_ORDER.map((id) => ({ id, name: FARM_DATA[id].name, ready: true }));

export const DEFAULT_REGION: FarmRegionId = 'gwangju';

export function regionOf(id: string): Region {
  return REGIONS.find((r) => r.id === id) ?? REGIONS[0];
}

export function farmOf(id: string): FarmData {
  return FARM_DATA[(FARM_ORDER as string[]).includes(id) ? (id as FarmRegionId) : DEFAULT_REGION];
}

/** 고른 작기 (plan.season = 작기 번호 '0'·'1'). 없으면 첫 작기 */
export function cropOf(regionId: string, season: string): FarmCrop {
  const crops = farmOf(regionId).crops;
  return crops[Number(season)] ?? crops[0];
}

/** 첫 칸(start 00시)에서 n시간 뒤 날짜 YYYY-MM-DD */
export function dateAtHour(farm: FarmData, hour: number) {
  const d = new Date(farm.start + 'T00:00:00Z');
  d.setUTCHours(d.getUTCHours() + hour);
  return d.toISOString().slice(0, 10);
}

/** 그 시각이 추정 구간인지 (온실 안 온도·바깥 기온 기준, 화면 "추정" 표시용) */
export function estimatedHours(farm: FarmData) {
  const t0 = Date.parse(farm.start + 'T00:00:00Z');
  const at = (s: string) => Math.round((Date.parse(s + ':00:00Z') - t0) / 3_600_000);
  const set = new Set<number>();
  for (const e of farm.estimated) {
    if (e.field !== 'inside.temp' && e.field !== 'outside.temp') continue;
    for (let h = at(e.from); h <= at(e.to); h++) set.add(h);
  }
  return set;
}
