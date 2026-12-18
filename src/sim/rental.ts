/**
 * 임대형 스마트팜 임대료 (담당: 최준원) — 12-15 화면 시안 J
 *
 * 임대 온실 위치와 온실 기록 지역(4곳)이 안 맞아서(12-14 서우님), 고른 지역·면적으로 임대료를 계산하고 실제 공고는 비교·링크로만 보여 줌.
 * 계산: 2026 지역특화 임대형 스마트팜 사업시행지침의 경작특례 = 그 도의 ㎡당 농작물수입 × 1/10 × 면적.
 * 땅·온실을 따로 치는 지자체(평창·부여 공고)는 × 2 → 화면에는 범위로, 게임 비용에는 지침 기본(× 1)을 씀.
 * ㎡당 농작물수입: 국가데이터처 농가경제조사 2025 (src/data/rental-farms.json rentRule.cropIncome)
 */
import rentalData from '@/data/rental-farms.json';
import { RENTAL_FARMS, type RentalFarm, type RentalUnit } from '@/data/rental-map';

import type { FarmPlan } from './farm-plan';

export { RENTAL_FARMS, type RentalFarm, type RentalUnit };

const CROP_INCOME = rentalData.rentRule.cropIncome.values as Record<string, number>;

/** 온실 기록 지역 → 도 */
export const SIDO_OF: Record<string, string> = { gwangju: '경기', sacheon: '경남', gimje: '전북', cheorwon: '강원' };

/** 고른 지역의 도, ㎡당 농작물수입, ㎡당 1년 임대료(1/10) */
export function rentRateOf(region: string) {
  const sido = SIDO_OF[region] ?? '경기';
  const income = CROP_INCOME[sido];
  return { sido, income, perM2: income / 10 };
}

/** 임대 면적 ㎡ = 고른 면적 */
export const rentAreaOf = (plan: FarmPlan) => plan.area;

/** 연 임대료 (만 원, 지침 기본 × 1) */
export const rentYearOf = (plan: FarmPlan) => Math.round((rentRateOf(plan.region).perM2 * plan.area) / 10000);

/** 연 임대료 범위 (만 원): × 1 ~ 땅·온실 따로 × 2 */
export function rentRangeOf(region: string, area: number): [number, number] {
  const lo = (rentRateOf(region).perM2 * area) / 10000;
  return [lo, lo * 2];
}

/** 공고 원문이나 공식 누리집에서 임대료를 확인한 곳 */
export const isOfficial = (f: RentalFarm) => f.lv === '공고 원문' || f.lv === '공식 누리집';

/** 다른 도 값을 쓰는 곳 (옹진 공고는 경기 농작물수입을 씀) */
const NEAR: Record<string, string> = { ongjin: '경기' };
/** 땅·온실을 따로 쳐 × 2 한 곳 (rental-farms.json rentNote) */
const DOUBLE = new Set(['pyeongchang', 'buyeo']);

export type RentNotice = {
  id: string; name: string; sido: string; near?: string; method: string; cropRule: boolean;
  perM2: number; perM2Text: string; press: boolean; status: string; url?: string;
};

/**
 * 비교에 쓰는 실제 공고: 임대료가 공고 원문·누리집으로 확인된 곳 + 보도뿐인 곳은 온실 기록 4개 지역의 도일 때만(김제)
 * ㎡당 값은 구획 중 가장 싼 값 (고흥처럼 범위면 가운데 값)
 */
export const RENT_NOTICES: RentNotice[] = RENTAL_FARMS.filter(
  (f) => f.u.length > 0 && (isOfficial(f) || Object.values(SIDO_OF).includes(f.sido)),
)
  .map((f) => {
    const u = f.u.reduce((a, b) => (b.pn < a.pn ? b : a));
    return {
      id: f.id, name: f.n, sido: f.sido, near: NEAR[f.id],
      method: f.m + (DOUBLE.has(f.id) ? ' × 2' : ''), cropRule: f.m === '경작특례',
      perM2: u.pn, perM2Text: u.p, press: f.lv === '보도', status: f.st, url: f.url,
    };
  })
  .sort((a, b) => a.perM2 - b.perM2);
