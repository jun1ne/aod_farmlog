/**
 * 지역 선택 (12-15 박서우: 파주 기상청 날씨 → 농촌진흥청 대표 농가 4곳으로 바꿈)
 *
 * 지역마다 그 지역 대표 농가의 실제 1시간 기록(온실 안 온도·습도, 바깥 기온·일사)을 씀.
 * 기록을 주 데이터로 바꾸는 일은 src/data/farm-season.ts. 고른 농가·보정 근거는 README "데이터 형식", docs/시뮬레이션데이터/
 */
import { farmSeasons } from '@/data/farm-season';
import { FARM_DATA, FARM_ORDER } from '@/data/farms';

export type Region = { id: string; name: string; ready: boolean; pattern: string };

export const REGIONS: Region[] = FARM_ORDER.map((id) => ({ id, name: FARM_DATA[id].name, ready: true, pattern: FARM_DATA[id].pattern }));

/** 없는 지역(예: 예전 저장본의 'paju')이면 첫 지역 */
export function regionOf(id: string) {
  return REGIONS.find((r) => r.id === id) ?? REGIONS[0];
}

/** 그 지역 농가의 작형 목록 (토마토) */
export { farmSeasons as regionSeasons };
