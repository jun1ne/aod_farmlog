/**
 * 새 스마트팜 설계와 처음 투자비 계산 (담당: 최준원)
 *
 * 금액 단위는 모두 만 원. 근거:
 * - 소득·경영비: 2024 농산물소득조사 (농촌진흥청, 10a 기준)
 * - 장비 단가: 2025 ICT기자재 단가집 중앙값 (스마트팜코리아), 커튼·스크린은 2024 농식품사업 시행지침서 기준단가(시공 포함)
 * - 온실 시공비: 2026 온실신축 지침 기준단가 (파이프 비닐 7.5만 원/㎡, 철골 유리 30만 원/㎡). 단동도 비닐 기준단가를 씀
 * - 유리온실 시공비·온실 신축 지원: 2026 스마트팜 온실 신·개축 공모 사업단가 (유리 30만 원/㎡, 파이프비닐 7.5만 원/㎡,
 *   국비 20·지방비 30·융자 30·자부담 20%, 연동 0.3ha 이상)
 * - 장비는 지원사업별로 고름 (12-14 시안 '새 설계 A'). 제어기만 ICT 공식 구분(단순=간편제어관리 / 복합 환경관리)
 * - 지원 비율 (2024 농식품사업 시행지침): ICT 시설보급·시설원예 현대화·에너지 절감시설 보조 55%(국비 25+지방비 30)·융자 25%,
 *   공기열 냉난방(에너지 이용효율화) 보조 60%·융자 30% — 온실 1,000㎡ 이상, 2중 보온(커튼) 필요, 보조 난방 필수·보조 난방은 지원 없음
 * - 온풍기(등유): 장비 지원 제외. 가격은 정부융자지원 농업기계 목록집(2024. 7.) 25만 kcal/h 융자한도 568만 + 부가세 = 625만
 *   (판매가 자료가 없어 융자한도를 씀 · 실제 값은 더 들 수 있음). 농기계 구입 융자로 568만까지
 * - 무인 방제기·운반차·관수관비기·양액공급기: 2025 단가집 중앙값. 유동팬 대당 17만(단가집 중앙값)
 * - 차광 스크린(차광률 45~55%): 2025 단가집 '차광스크린' 4개 모델 중앙값 ㎡당 3,340원(자재값, 시공 별도) — 시설원예 현대화 '차광·차열시설' (2024 시행지침)
 * - 대수(1,000㎡당 난방기·CO2 1대, 개폐기 4대, 유동팬 8대)는 게임 설정값 (유동팬 대수 근거 확인 중)
 * - 운영 중 위기 선택지에서 들인 장비(bought)는 지원 없이 내 돈
 */

import { rentAreaOf, rentYearOf } from './rental';

export type CropId = 'tomato' | 'cherry' | 'strawberry' | 'paprika' | 'cucumber';
export type BuildMode = 'build' | 'rent';
export type Structure = 'multi' | 'single';
export type Cover = 'vinyl' | 'glass';
export type Method = 'soil' | 'hydro';
/** 제어기: 단순(간편제어관리) · 복합 환경관리 */
export type Controller = 'simple' | 'complex';
/**
 * 난방기: 온풍기(등유) · 히트펌프(+보조 온풍기). 12-15: 토마토는 겨울에 난방 없이는 얼어 죽어서 '없음'을 뺌 (서우님 요청).
 * 'none'은 예전 저장본·난방기 없는 상태 표시에만 씀
 */
export type HeaterKind = 'none' | 'oil' | 'hp';
/** 보온커튼: 없음 · 1층(PE) · 2층(PE+알루미늄) — 난방부하계수는 src/engine/house.ts HEAT_LOSS_KCAL (12-15) */
export type CurtainKind = 'none' | 'pe1' | 'peAl2';
/** 넣고 뺄 수 있는 장비 (현대화 장비) */
export type EquipKey = 'vent' | 'fan' | 'irr' | 'co2' | 'spray' | 'cart' | 'shade';
/** 운영 중에 들일 수 있는 것: 장비 · 보온커튼(1층) · 온풍기 */
export type BuyKey = EquipKey | 'curtain' | 'oil';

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
  ctl: Controller;
  equip: Record<EquipKey, boolean>;
  /** null = 아직 안 고름 (고르기 전엔 운영 시작 못 함) */
  heat: HeaterKind | null;
  curtain: CurtainKind;
  /** 운영 중 위기 선택지에서 들인 장비 (지원 없이 내 돈) */
  bought?: BuyKey[];
  /** (예전) 임대형 지도에서 고른 곳 id·구획 번호. 12-15부터 임대료는 지역·면적으로 계산(src/sim/rental.ts) */
  rentFarm?: string;
  rentUnit?: number;
};

export const DEFAULT_PLAN: FarmPlan = {
  region: 'gwangju', crop: 'tomato', season: '0', mode: 'build', area: 1000,
  structure: 'multi', cover: 'vinyl', method: 'soil', ctl: 'simple',
  equip: { vent: true, fan: true, irr: true, co2: false, spray: false, cart: false, shade: false },
  heat: null,
  curtain: 'none',
};

type OldPlan = Omit<FarmPlan, 'equip' | 'curtain'> & {
  level?: number;
  equip?: Partial<Record<EquipKey | 'curtain' | 'screen', boolean>>;
  curtain?: CurtainKind;
};

/** 예전 저장본을 지금 고르기로 옮김: 장비 수준(level) → 장비별, 보온커튼·AL 스크린 켜고 끄기 → 커튼 종류, 파주·봄/가을 → 지역 4곳·작기 */
export function migratePlan(p: OldPlan): FarmPlan {
  let q: OldPlan = p;
  if (!q.equip || !q.ctl) {
    const lv = q.level ?? 1, hydro = q.method === 'hydro';
    q = {
      ...q,
      ctl: lv >= 2 ? 'complex' : 'simple',
      equip: { vent: true, fan: false, irr: hydro || lv >= 1, co2: lv >= 2, spray: false, cart: false, shade: false, curtain: lv >= 1, screen: lv >= 2 },
      heat: 'hp',
    };
  }
  const e = q.equip ?? {};
  const curtain: CurtainKind = q.curtain ?? (e.curtain ? (e.screen ? 'peAl2' : 'pe1') : 'none');
  const { level: _l, ...rest } = q;
  return {
    ...rest,
    region: ['gwangju', 'sacheon', 'gimje', 'cheorwon'].includes(q.region) ? q.region : 'gwangju',
    season: /^\d+$/.test(q.season) ? q.season : '0',
    equip: { vent: !!e.vent, fan: !!e.fan, irr: !!e.irr, co2: !!e.co2, spray: !!e.spray, cart: !!e.cart, shade: !!e.shade },
    heat: q.heat === 'none' ? null : q.heat,
    curtain,
    bought: q.bought?.filter((b) => (b as string) !== 'screen'),
  };
}

/** 지원사업 (태그) */
export type Program = 'ict' | 'mod' | 'eng' | 'eff' | 'loan' | 'none' | 'mid';

export const PROGRAMS: Record<Program, { tag: string; sub: number; loan: number }> = {
  ict: { tag: 'ICT 시설보급', sub: 0.55, loan: 0.25 },
  mod: { tag: '시설원예 현대화', sub: 0.55, loan: 0.25 },
  eng: { tag: '에너지 절감', sub: 0.55, loan: 0.25 },
  eff: { tag: '에너지 이용효율화', sub: 0.6, loan: 0.3 },
  loan: { tag: '농기계 융자만', sub: 0, loan: 0 },
  none: { tag: '지원 없음', sub: 0, loan: 0 },
  mid: { tag: '운영 중 설치', sub: 0, loan: 0 },
};

export type EquipItem = {
  key: EquipKey | 'ctl' | 'oil' | 'hp' | 'aux' | 'media' | 'curtain';
  name: string;
  /** 가격 근거 한 줄 */
  src: string;
  /** 만 원. null = 근거 확인 중 */
  price: number | null;
  program: Program;
  /** 농기계 구입 융자 한도 (만 원) */
  loanCap?: number;
  /** 지원이 안 되는 까닭 등 */
  note?: string;
};

export const EQUIP_ORDER: EquipKey[] = ['vent', 'fan', 'irr', 'co2', 'spray', 'cart', 'shade'];

export const units = (plan: FarmPlan) => {
  const s = plan.area / 1000;
  return { u: Math.ceil(s), vents: Math.round(4 * s), fans: Math.round(8 * s) };
};

/** 장비 하나의 이름·가격·지원사업 */
export function equipInfo(plan: FarmPlan, key: EquipKey): EquipItem {
  const { u, vents, fans } = units(plan);
  switch (key) {
    case 'vent': return { key, name: `천창 개폐기 ${vents}대`, src: '대당 68만', price: 68 * vents, program: 'mod' };
    case 'fan': return { key, name: `유동팬 ${fans}대`, src: '대당 17만 · 대수 근거 확인 중', price: 17 * fans, program: 'mod' };
    case 'irr':
      return plan.method === 'hydro'
        ? { key, name: '양액공급기', src: '단가집 중앙값', price: 1100, program: 'mod' }
        : { key, name: '관수관비기', src: '단가집 중앙값', price: 464, program: 'mod' };
    case 'co2': return { key, name: u > 1 ? `CO2 발생기 ${u}대` : 'CO2 발생기', src: '단가집 중앙값', price: 243 * u, program: 'mod' };
    case 'spray': return { key, name: '무인 방제기', src: '단가집 중앙값', price: 1000, program: 'mod' };
    case 'cart': return { key, name: '운반차', src: '단가집 중앙값', price: 490, program: 'mod' };
    case 'shade': return { key, name: '차광 스크린', src: '㎡당 0.33만 · 차광 50% · 단가집 중앙값(자재값)', price: Math.round(0.334 * plan.area), program: 'mod' };
  }
}

/** 온풍기 (등유, 25만 kcal/h · 1,000㎡당 1대) */
export function oilHeaterInfo(plan: FarmPlan, name = '온풍기'): EquipItem {
  const { u } = units(plan);
  return { key: 'oil', name: u > 1 ? `${name} ${u}대` : name, src: '등유 25만 kcal/h · 농기계 융자 목록집', price: 625 * u, program: 'loan', loanCap: 568 * u };
}

/**
 * 보온커튼 (에너지 절감시설). 가격 = 2024 시행지침 기준단가(시공 포함): 다겹보온커튼 ㎡당 1.3만, 2층은 + 알루미늄스크린 1.1만
 */
export function curtainInfo(plan: FarmPlan, kind: Exclude<CurtainKind, 'none'>): EquipItem {
  return kind === 'pe1'
    ? { key: 'curtain', name: '보온커튼 1층', src: '㎡당 1.3만 · 열 절감 30%', price: Math.round(1.3 * plan.area), program: 'eng' }
    : { key: 'curtain', name: '보온커튼 2층 (+알루미늄)', src: '㎡당 2.4만 · 열 절감 65%', price: Math.round(2.4 * plan.area), program: 'eng' };
}

/** 히트펌프 지원 조건: 온실 1,000㎡ 이상 + 보온(보온커튼) */
export const hpSupported = (plan: FarmPlan) => plan.area >= 1000 && plan.curtain !== 'none';

/** 운영 중 들인 것의 가격 (지원 없이 내 돈) */
export function buyInfo(plan: FarmPlan, key: BuyKey): EquipItem {
  return key === 'oil' ? oilHeaterInfo(plan) : key === 'curtain' ? curtainInfo(plan, 'pe1') : equipInfo(plan, key);
}

/** 설계에서 고른 장비 + 운영 중 들인 장비 (임대형은 없음) */
export function equipmentOf(plan: FarmPlan): EquipItem[] {
  if (plan.mode === 'rent') return [];
  const { u } = units(plan);
  const list: EquipItem[] = [
    plan.ctl === 'complex'
      ? { key: 'ctl', name: '복합 제어기', src: '복합 환경관리 · 단가집 중앙값', price: 2000, program: 'ict' }
      : { key: 'ctl', name: '단순 제어기', src: '간편제어관리 · 단가집 중앙값', price: 316, program: 'ict' },
  ];
  for (const k of EQUIP_ORDER) {
    if (!plan.equip[k]) continue;
    list.push(equipInfo(plan, k));
    if (k === 'irr' && plan.method === 'hydro') list.push({ key: 'media', name: '배지·베드', src: '근거 확인 중', price: null, program: 'mod' });
  }
  if (plan.curtain !== 'none') list.push(curtainInfo(plan, plan.curtain));
  if (plan.heat === 'oil') list.push(oilHeaterInfo(plan));
  if (plan.heat === 'hp') {
    const ok = hpSupported(plan);
    list.push({ key: 'hp', name: u > 1 ? `히트펌프 ${u}대` : '히트펌프', src: '공기열 · 단가집 중앙값', price: 2200 * u, program: ok ? 'eff' : 'none', note: ok ? undefined : '보온커튼이 없어 지원 조건이 안 맞아요' });
    list.push({ ...oilHeaterInfo(plan, '보조 온풍기'), key: 'aux', src: '정전 대비 · 등유' });
  }
  for (const b of plan.bought ?? []) {
    const it = buyInfo(plan, b);
    // 온풍기는 운영 중에 사도 농기계 융자 대상
    list.push({ ...it, name: `${it.name} (운영 중 설치)`, program: 'mid', loanCap: b === 'oil' ? it.loanCap : undefined });
  }
  return list;
}

/** 항목 하나의 보조·융자 (만 원) */
export function supportOf(it: EquipItem) {
  const p = it.price ?? 0, pr = PROGRAMS[it.program];
  return { sub: p * pr.sub, loan: p * pr.loan + Math.min(p, it.loanCap ?? 0) };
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
  /** 처음 내 돈 = 전부 − 보조 − 융자 */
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
    // 임대형: 고른 면적 · 연 임대료 = 도 ㎡당 농작물수입 × 1/10 × 면적 (src/sim/rental.ts)
    const area = rentAreaOf(plan), rentYear = rentYearOf(plan);
    const income = (cm.income * area) / 1000;
    return {
      rent: true, house: 0, equip: 0, total: 0, houseEligible: false, subsidy: 0, loan: 0, own: rentYear,
      opex: Math.round((cm.opex * area) / 1000), income, paybackYears: rentYear / income,
      rentYear, rentArea: area, pendingItems: [],
    };
  }
  const glass = plan.cover === 'glass';
  const house = (glass ? 30 : 7.5) * plan.area;
  const items = equipmentOf(plan);
  const equip = items.reduce((s, it) => s + (it.price ?? 0), 0);
  const eqSub = items.reduce((s, it) => s + supportOf(it).sub, 0);
  const eqLoan = items.reduce((s, it) => s + supportOf(it).loan, 0);
  const houseEligible = plan.structure === 'multi' && plan.area >= 3000;
  const base = houseEligible ? Math.min(house, (glass ? 30 : 7.5) * plan.area) : 0;
  const houseOwn = base * 0.2 + (house - base), houseLoan = base * 0.3, houseSub = base * 0.5;
  const own = houseOwn + (equip - eqSub - eqLoan);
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
