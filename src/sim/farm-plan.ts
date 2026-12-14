/**
 * 새 스마트팜 설계와 처음 투자비 계산 (담당: 최준원)
 *
 * 금액 단위는 모두 만 원. 근거:
 * - 소득·경영비: 2024 농산물소득조사 (농촌진흥청, 10a 기준)
 * - 장비 단가: 2025 ICT기자재 단가집 중앙값 (스마트팜코리아), 커튼·스크린은 2024 농식품사업 시행지침서 기준단가(시공 포함)
 * - 비닐온실 시공비: 3.3㎡당 단동 31만·연동 46만 원 (농진청 2025. 9. 발표 보도)
 * - 유리온실 시공비·온실 신축 지원: 2026 스마트팜 온실 신·개축 공모 사업단가 (유리 30만 원/㎡, 파이프비닐 7.5만 원/㎡,
 *   국비 20·지방비 30·융자 30·자부담 20%, 연동 0.3ha 이상)
 * - 장비 지원: 2024 시행지침 ICT융복합 (국비 25·지방비 30·융자 25·자부담 20%), 냉난방기(히트펌프)는 지원 제외
 * - 대수(1,000㎡당 1대, 개폐기 4대)는 게임 설정값
 */

import { rentAreaOf, rentYearOf } from './rental';

export type CropId = 'tomato' | 'cherry' | 'strawberry' | 'paprika' | 'cucumber';
export type BuildMode = 'build' | 'rent';
export type Structure = 'multi' | 'single';
export type Cover = 'vinyl' | 'glass';
export type Method = 'soil' | 'hydro';
/** 장비 수준 0 기본 · 1 표준 · 2 고급 */
export type EquipLevel = 0 | 1 | 2;

export type CropInfo = {
  name: string;
  /** 밤 적온 (표시용) */
  night: string;
  /** 생육·병해충 로직이 준비된 작물 */
  logic: boolean;
  /** 토경·수경 둘 다 있음 */
  both: boolean;
  /** 소득·경영비 (만 원/10a) */
  soil: { income: number; opex: number };
  hydro: { income: number; opex: number };
  seasons: { id: string; name: string; note: string }[];
};

export const CROPS: Record<CropId, CropInfo> = {
  tomato: {
    name: '토마토', night: '15~17℃', logic: true, both: true,
    soil: { income: 1074.1, opex: 976.8 }, hydro: { income: 1764.5, opex: 2437 },
    seasons: [{ id: 'spring', name: '봄', note: '3월 정식' }, { id: 'autumn', name: '가을', note: '9월 정식' }],
  },
  cherry: {
    name: '방울토마토', night: '15~17℃', logic: false, both: true,
    soil: { income: 1069.1, opex: 956.5 }, hydro: { income: 1208.2, opex: 1678 },
    seasons: [{ id: 'spring', name: '봄', note: '3월 정식' }, { id: 'autumn', name: '가을', note: '9월 정식' }],
  },
  strawberry: {
    name: '딸기', night: '10℃ 안팎', logic: false, both: true,
    soil: { income: 1068.6, opex: 1562.1 }, hydro: { income: 1499.9, opex: 2078.3 },
    seasons: [{ id: 'forcing', name: '촉성', note: '9월 정식 · 겨울 수확' }],
  },
  paprika: {
    name: '파프리카', night: '18~20℃', logic: false, both: false,
    soil: { income: 1146.1, opex: 2942.1 }, hydro: { income: 1146.1, opex: 2942.1 },
    seasons: [{ id: 'winter', name: '겨울', note: '8월 하순 정식' }, { id: 'summer', name: '여름', note: '3월 하순 정식' }],
  },
  cucumber: {
    name: '오이', night: '15~18℃', logic: false, both: false,
    soil: { income: 1288.4, opex: 1230 }, hydro: { income: 1288.4, opex: 1230 },
    seasons: [{ id: 'spring', name: '봄', note: '날짜 확인 중' }, { id: 'autumn', name: '가을', note: '날짜 확인 중' }],
  },
};

export const CROP_ORDER: CropId[] = ['tomato', 'cherry', 'strawberry', 'paprika', 'cucumber'];

export type FarmPlan = {
  region: string;
  crop: CropId;
  season: string;
  mode: BuildMode;
  /** ㎡ */
  area: 1000 | 3300;
  structure: Structure;
  cover: Cover;
  method: Method;
  level: EquipLevel;
  /** 임대형: 고른 곳 id (src/data/rental-map.ts)와 구획 번호 */
  rentFarm?: string;
  rentUnit?: number;
};

export const DEFAULT_PLAN: FarmPlan = {
  region: 'paju', crop: 'tomato', season: 'spring', mode: 'build', area: 1000,
  structure: 'multi', cover: 'vinyl', method: 'soil', level: 1,
};

export type EquipItem = {
  name: string;
  /** 만 원. null = 근거 확인 중 */
  price: number | null;
  /** 지원 대상인지 (냉난방기는 제외) */
  eligible: boolean;
  min: EquipLevel;
  max: EquipLevel;
};

/** 장비 수준과 면적에 따라 들어가는 장비 */
export function equipmentOf(plan: FarmPlan): EquipItem[] {
  return allEquipment(plan).filter((it) => plan.level >= it.min && plan.level <= it.max);
}

/** 고를 수 있는 장비 전체 (설계 화면 장비 칩: 들어가는 것은 켜고, 아닌 것은 흐리게) */
export function allEquipment(plan: FarmPlan): EquipItem[] {
  const s = plan.area / 1000, u = Math.ceil(s), vents = Math.round(4 * s);
  const list: EquipItem[] = [
    { name: '단순 제어기', price: 316, eligible: true, min: 0, max: 1 },
    { name: '복합 제어기', price: 2000, eligible: true, min: 2, max: 2 },
    { name: `천창 개폐기 ${vents}대`, price: 68 * vents, eligible: true, min: 0, max: 2 },
    { name: '보온커튼', price: Math.round(1.3 * plan.area), eligible: true, min: 1, max: 2 },
    { name: u > 1 ? `히트펌프 ${u}대` : '히트펌프', price: 2200 * u, eligible: false, min: 1, max: 2 },
    { name: u > 1 ? `CO2 발생기 ${u}대` : 'CO2 발생기', price: 243 * u, eligible: true, min: 2, max: 2 },
    { name: 'AL 스크린', price: Math.round(1.1 * plan.area), eligible: true, min: 2, max: 2 },
  ];
  if (plan.method === 'soil') list.push({ name: '관수관비기', price: 464, eligible: true, min: 1, max: 2 });
  else list.push({ name: '양액공급기', price: 1100, eligible: true, min: 0, max: 2 }, { name: '배지·베드', price: null, eligible: true, min: 0, max: 2 });
  return list;
}

export type Investment = {
  rent: boolean;
  /** 온실 시공비 */
  house: number;
  equip: number;
  total: number;
  /** 온실 신축 지원 대상 (연동·3,000㎡ 이상) */
  houseEligible: boolean;
  /** 보조금 (국비+지방비) */
  subsidy: number;
  loan: number;
  /** 처음 내 돈 = 자부담 + 지원 제외 장비 + 사업단가 초과분 */
  own: number;
  /** 1년 경영비 */
  opex: number;
  /** 농가 평균 1년 소득 (내 면적 기준) */
  income: number;
  /** 회수 기간(년) = 내 돈 ÷ 1년 소득 */
  paybackYears: number;
  /** 임대형: 연 임대료, 면적 */
  rentYear?: number;
  rentArea?: number;
  /** 수경 배지·베드 비용이 아직 확인 중 */
  pendingItems: string[];
};

export function investmentOf(plan: FarmPlan): Investment {
  const crop = CROPS[plan.crop];
  const cm = plan.method === 'hydro' ? crop.hydro : crop.soil;
  if (plan.mode === 'rent') {
    // 임대형: 고른 곳 공고의 구획 면적·연 임대료 (src/sim/rental.ts). 고르기 전에는 1,000㎡·임대료 0
    const area = rentAreaOf(plan), rentYear = rentYearOf(plan);
    const income = (cm.income * area) / 1000;
    return {
      rent: true, house: 0, equip: 0, total: 0, houseEligible: false, subsidy: 0, loan: 0, own: rentYear,
      opex: Math.round((cm.opex * area) / 1000), income, paybackYears: rentYear / income,
      rentYear, rentArea: area, pendingItems: [],
    };
  }
  const pyeong = plan.area / 3.3058;
  const glass = plan.cover === 'glass';
  const house = glass ? 30 * plan.area : (plan.structure === 'single' ? 31 : 46) * pyeong;
  const items = equipmentOf(plan);
  const equip = items.reduce((s, it) => s + (it.price ?? 0), 0);
  const elig = items.filter((it) => it.eligible).reduce((s, it) => s + (it.price ?? 0), 0);
  const notEligible = equip - elig;
  const houseEligible = plan.structure === 'multi' && plan.area >= 3000;
  const base = houseEligible ? Math.min(house, (glass ? 30 : 7.5) * plan.area) : 0;
  const houseOwn = base * 0.2 + (house - base), houseLoan = base * 0.3, houseSub = base * 0.5;
  const eqSub = elig * 0.55, eqLoan = elig * 0.25, eqOwn = elig * 0.2;
  const own = houseOwn + eqOwn + notEligible;
  const income = (cm.income * plan.area) / 1000;
  return {
    rent: false, house, equip, total: house + equip, houseEligible,
    subsidy: houseSub + eqSub, loan: houseLoan + eqLoan, own,
    opex: Math.round((cm.opex * plan.area) / 1000), income, paybackYears: own / income,
    pendingItems: items.filter((it) => it.price === null).map((it) => it.name),
  };
}

/** 만 원 → "1억 8,467만" */
export function man(v: number) {
  const n = Math.round(v);
  const eok = Math.floor(n / 10000), rest = n % 10000;
  if (!eok) return `${rest.toLocaleString()}만`;
  return `${eok}억${rest ? ` ${rest.toLocaleString()}만` : ''}`;
}

/** 원 → "3만 9,500원" / "8,200원" */
export function won(v: number) {
  const n = Math.round(v / 100) * 100;
  if (n >= 10000) {
    const m = Math.floor(n / 10000), rest = n % 10000;
    return `${m.toLocaleString()}만${rest ? ` ${rest.toLocaleString()}` : ''}원`;
  }
  return `${n.toLocaleString()}원`;
}
