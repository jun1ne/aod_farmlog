/**
 * 임대형 스마트팜 고르기 (담당: 최준원)
 * 고른 곳·구획의 공고 면적과 임대료로 계산함. 임대료가 공고 원문·공식 누리집에 나온 곳만 고를 수 있음
 * (보도로만 확인된 곳과 임대료를 못 찾은 곳은 지도에 보이지만 고를 수 없음).
 */
import { RENTAL_FARMS, type RentalFarm, type RentalUnit } from '@/data/rental-map';

import type { FarmPlan } from './farm-plan';

export { RENTAL_FARMS, type RentalFarm, type RentalUnit };

/** 공고 원문이나 공식 누리집에서 임대료를 확인한 곳 */
export const isOfficial = (f: RentalFarm) => f.lv === '공고 원문' || f.lv === '공식 누리집';

/** 고를 수 있는 곳 = 임대료가 공고로 확인된 곳 */
export const canPick = (f: RentalFarm) => f.u.length > 0 && isOfficial(f);

export const farmOf = (id?: string) => RENTAL_FARMS.find((x) => x.id === id);

/** 계획에서 고른 곳·구획 (안 골랐거나 고를 수 없는 곳이면 null) */
export function rentalOf(plan: FarmPlan): { farm: RentalFarm; unit: RentalUnit } | null {
  const farm = farmOf(plan.rentFarm);
  if (!farm || !canPick(farm)) return null;
  return { farm, unit: farm.u[plan.rentUnit ?? 0] ?? farm.u[0] };
}

/** 임대 면적 ㎡ (아직 안 골랐으면 1,000㎡ 기준으로 보여 줌) */
export const rentAreaOf = (plan: FarmPlan) => rentalOf(plan)?.unit.a ?? 1000;

/** 연 임대료 (만 원) = ㎡당 1년 임대료 × 면적. 공고가 범위면 가운데 값 */
export const rentYearOf = (plan: FarmPlan) => {
  const r = rentalOf(plan);
  return r ? Math.round((r.unit.pn * r.unit.a) / 10000) : 0;
};
