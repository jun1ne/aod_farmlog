/**
 * 게임 엔진이 주고받는 데이터 모양 (담당: 박서우)
 *
 * 화면(src/screens/)은 이 타입만 보고 엔진을 부릅니다.
 * 모양을 바꾸면 최준원에게 바로 알리고 README의 "데이터 형식"도 함께 고칩니다.
 */

import type { PestState, PestWeekLog } from './pest';

/** 온실 종류: 연동온실 / 단동온실 */
export type GreenhouseType = 'multi' | 'single';

/** 작형: 봄재배(반촉성, 3/16 정식) / 가을재배(억제, 9/9 정식) — 기획서 v0.6 6.1. 12/2 박서우: id를 'forcing' → 'autumn'으로 바꿈 */
export type CropSeason = 'spring' | 'autumn';

/** 판을 시작할 때 고르는 조건 */
export type GameSettings = {
  greenhouse: GreenhouseType;
  season: CropSeason;
  /** 실제 날씨 연도 (예: 2024) */
  year: number;
  /**
   * 작기 상한 날짜 YYYY-MM-DD. 있으면 SEASON_DATES(반촉성 7/31·억제 12/31) 대신 이 날까지만 계산.
   * 창업 시뮬레이터의 농가 기록(src/sim/season.ts settingsOf)은 농가마다 정식일·기록 끝이 달라서 기록 마지막 날을 넣음
   */
  capDate?: string;
  /**
   * true면 4화방 고정 적심(TRUSS_COUNT) 대신 "작기 안에 익을 수 있는 화방까지" 키움 (growth.ts computeCalendar).
   * 창업 시뮬레이터(1년 장기재배 등 작기 길이가 농가마다 다름)에서 씀. 없으면 예전처럼 4화방
   */
  autoTopping?: boolean;
};

/** 위기 종류 (화면 아이콘·색과 원인 분석에 사용) */
export type EventKind = 'heat' | 'cold' | 'humid' | 'dark';

/**
 * 실제 데이터에서 뽑은 위기 구간 — 실제로 일어난 일만 담음.
 * 고를 수 있는 대응(선택지)은 엔진의 EVENT_CHOICES 표에서 getChoices(event)로 가져옴.
 */
export type WeekEvent = {
  /** 위기 구간 이름. 여러 주에 걸친 위기는 걸친 주마다 같은 id (예: "heat-2024-08") */
  id: string;
  kind: EventKind;
  /** 예: "폭염 사흘 연속" */
  title: string;
  /** 예: "파주 연동온실 실측 · 2024년 8월" */
  source: string;
  /** 상황 설명 (예: "실제 이 온실은 사흘 내내 한낮에 위험선 가까이 올라갔어요.") */
  detail: string;
};

/**
 * 환경 효과 (actions.ts). 카드와 위기 선택이 이 효과로 바뀌어 계산됨.
 * 같은 효과는 한 번만, 같은 계열(vent < ventMax)은 강한 것 하나만 적용
 */
export type EffectId = 'vent' | 'ventMax' | 'shade' | 'curtain' | 'lighting' | 'fog' | 'heater' | 'leafThin' | 'cleanFilm';

/** 위기 선택지 하나 (엔진의 EVENT_CHOICES 표에 위기 종류별로 있음) */
export type EventChoice = {
  id: string;
  label: string;
  /** 한 줄 장단점 (예: "돈은 안 들지만 한낮엔 2~3도밖에 못 내려요") */
  summary: string;
  /** 노동력 칸 수 */
  labor: number;
  /** 예산(원) */
  cost: number;
  /** 위기 피해를 얼마나 줄이는지 0~1 (게임 설정값, 예전 임시 계산용. 생육 로직은 effects로 계산) */
  mitigation: number;
  /** 이 선택이 내는 환경 효과. 카드와 같은 효과는 한 번만 적용되고, 그 카드는 화면에서 비활성화 */
  effects: EffectId[];
  /** 고른 뒤 보여 줄 결과와 원리 (예: "차광으로 한낮 온도를 낮춰 꽃이 덜 떨어졌어요...") */
  result: string;
  /** 이 선택으로 도감에 기록되는 항목 (예: "고온 착과 불량") */
  dex?: string;
};

/**
 * 한 주(1턴) 동안의 온실 안 실측값.
 * 배열은 30분 간격 값 (한 주 = 336칸). 센서가 비어 있던 칸은 null.
 */
export type WeekData = {
  /** 1부터 시작하는 주차 */
  week: number;
  /** 그 주 첫날 (YYYY-MM-DD) */
  startDate: string;
  temp: (number | null)[];
  humidity: (number | null)[];
  co2: (number | null)[];
  /** 광량 (μmol/m²/s, 광합성에 쓰이는 빛의 양 PPFD — 파주 데이터 schema.json 단위) */
  light: (number | null)[];
  /** 센서 정지로 비어 있어 정제 때 채운 칸 번호(0~335). 네 값 중 하나라도 채웠으면 들어감. 없으면 모두 실측 */
  filled?: number[];
  event?: WeekEvent;
};

/** 매주 고르는 할 일 카드 */
export type CardId = 'vent' | 'shade' | 'water' | 'prune' | 'curtain' | 'lighting' | 'pestControl' | 'fungicide';

export type ActionCard = {
  id: CardId;
  label: string;
  /** 카드에 보일 짧은 효과 (예: "온도 −3°C · 습도 −8%") */
  hint: string;
  /** 노동력 칸 수 (한 주 최대 3칸) */
  labor: number;
  /** 예산(원) */
  cost: number;
  /** 긴 효과 설명 — 근거는 기획서 6.3 */
  effect: string;
};

/** 한 주를 진행한 기록 (결과 화면의 주차별 원인 분석에 사용) */
export type WeekLog = {
  week: number;
  cards: CardId[];
  /** 위기 주의 기록. 대응을 고르지 않았으면 choiceId = 'none' (12-09: 쓰지 않게 된 mitigation 뺌) */
  event?: { id: string; kind: EventKind; title: string; choiceId: string };
  /** 그 주 생육에 일어난 일: 고온·저온 시간, 원인별 잃은 열매, 화방 사건 (growth.ts growWeek) */
  growth: GrowthWeekReport;
  /** 그 주 끝 병해충 피해 상태 (src/engine/pest.ts, 담당: 최준원) */
  pest?: PestWeekLog;
  /** 그 주에 쓴 돈·번 돈 장부 줄 (src/engine/budget.ts weekMoney, 담당: 최준원) */
  money?: MoneyItem[];
};

/** 한 번 설치하면 끝까지 남는 설비 (budget.ts EQUIPMENT) */
export type EquipmentId = 'curtain' | 'shade' | 'fog' | 'lighting';

/** 장부 한 줄. amount는 원(쓴 돈·번 돈 모두 양수, group이 '매출'이면 번 돈) */
export type MoneyItem = {
  group: '매출' | '설비 설치' | '설비 운영' | '소모' | '위기 대응' | '기본 경영비' | '일손';
  label: string;
  detail: string;
  amount: number;
  /** 매출 줄: 수확 kg */
  kg?: number;
  /** 난방 줄: 등유 L */
  liters?: number;
};

/** 게임 진행 상태 */
export type GameState = {
  /** 다음에 진행할 주차 (1부터) */
  week: number;
  budget: number;
  /** 작물 활력 0~100 (growth.vitality를 화면용으로 옮겨 둔 값) */
  vitality: number;
  /** 흙 수분 0~100 (growth.water를 화면용으로 옮겨 둔 값, 30 미만 마름·80 초과 과습) */
  water: number;
  /** 생육 상태: 작기 달력·화방별 착과·활력·수분·곁순 (growth.ts, 12-09 로직 합치기 때 넣음) */
  growth: GrowthState;
  /** 병해 위험 0~100 (병해충 계산의 가장 높은 위험 점수) */
  diseaseRisk: number;
  /** 병해충 계산 상태 (판 시작 때 생육 달력을 넣어 만듦) */
  pest: PestState;
  /** 이번 판에 새로 얻은 도감 항목 */
  dex: string[];
  log: WeekLog[];
  /** 설치한 설비 (한 번 설치하면 끝까지 남음, budget.ts) */
  installed?: EquipmentId[];
};

/** 결과 화면 요약 */
export type GameSummary = {
  grade: 'S' | 'A+' | 'A' | 'B+' | 'B' | 'C';
  /** 목표 대비 수확률 % */
  harvestPct: number;
  /** 상품 비율 % */
  qualityPct: number;
  /** 상품 수확률 % = 상품으로 거둔 양 ÷ 피해 없이 다 거뒀을 때 양 — 등급 점수 (12-09) */
  premiumHarvestPct: number;
  budgetLeft: number;
  budgetUsed: number;
  crisisHandled: number;
  crisisTotal: number;
  /** 수확이 줄어든 주차별 원인 (큰 순) */
  losses: { week: number; kind: EventKind | 'water' | 'pest'; title: string; detail: string; lossPct: number }[];
  /** 얻은 지식 (도감 항목) */
  lessons: string[];
};

/* ───────────── 생육 로직 (src/engine/growth.ts, 담당: 박서우) ─────────────
 * 기준: 팀 문서 「팜로그 토마토 작형(작기) 기준 및 근거」, 기획서 v0.6 6.1·6.2
 * 날짜(화방 개화·적심·수확)는 실측 온도로만 계산해 판마다 같고,
 * 플레이어의 관리는 화방별 착과율·기형과·열과·활력을 바꿔 수확량에 영향을 줌.
 */

/** 화방 하나의 작기 날짜 (실측 온도로 계산, 판 시작 때 정해짐) */
export type TrussCalendar = {
  /** 1부터 (아래 화방부터 먼저 피고 먼저 익음) */
  no: number;
  /** 정식일부터 센 날짜 번호 (정식일 = 0) */
  flowerDay: number;
  /** YYYY-MM-DD */
  flowerDate: string;
  /** 다 익은 날 (정식일 = 0). 작기 상한까지 못 익으면 null */
  harvestDay: number | null;
  harvestDate: string | null;
};

/** 한 판의 작기 달력 */
export type CropCalendar = {
  /** 정식일 YYYY-MM-DD (게임 시작) */
  plantDate: string;
  /** 1화방(정식일)부터 적심 화방까지 */
  trusses: TrussCalendar[];
  /** 이 작기에서 키우는 화방 수(적심 화방 번호). 4화방 고정이면 4. 없으면 4 (12-15 전 저장본) */
  trussCount?: number;
  /** 적심일 = 마지막 화방 개화일 */
  toppingDate: string | null;
  /** 첫 수확 = 1화방 성숙일 */
  firstHarvestDate: string | null;
  /** 수확 종료 = 마지막 화방 성숙일, 못 익으면 작기 상한일 */
  harvestEndDate: string;
  /** 수확 종료까지의 주 수 (정식 주 = 1주차) */
  totalWeeks: number;
  /** 작기 상한(반촉성 7/31, 억제 12/31)에 걸려 끝났는지 */
  endedByCap: boolean;
};

/** 화방 하나의 지금 상태 (주마다 바뀜) */
export type TrussState = TrussCalendar & {
  /** 착과율 0~1: 꽃이 열매로 맺힌 비율 = 기본 착과율 − heatLoss − warmNightLoss */
  setRate: number;
  /** 개화·착과 기간(꽃 핀 뒤 7일) 하루 평균 온도가 25℃를 넘어 줄어든 착과율 (기간 마지막 날 판정) */
  heatLoss: number;
  /** 예전 규칙(밤 20°C 이상 시간)으로 줄어든 착과율. 12-15부터 밤 온도는 하루 평균에 들어가 늘 0 (예전 저장본 호환용) */
  warmNightLoss: number;
  /** 착과 판정 기간 하루 평균 온도의 합·날 수 (주를 넘어가는 화방용) */
  setTempSum?: number;
  setTempDays?: number;
  /** 열매가 크는 동안(꽃 핀 다음 날 ~ 수확일) 하루 평균 온도의 합·날 수 → 그 화방 열매 크기 (12-23, 예전 저장본엔 없음) */
  growTempSum?: number;
  growTempDays?: number;
  /** 기형과 비율 0~1: 개화 무렵 저온으로 늘어남 */
  malformed: number;
  /** 열과 비율 0~1: 익을 무렵 온도차 크고 습한 날·마른 뒤 물 주기로 늘어남 */
  cracked: number;
  /** 열매가 크는 동안 빛이 부족했던 날 수 (당도·착색 저하) */
  lowLightDays: number;
  /** 수확할 때의 활력 (열매 크기에 반영). 아직 안 땄으면 null */
  vitalityAtHarvest: number | null;
};

/** 생육 상태 (GameState와 따로 두고, 로직 합치기 때 GameState에 넣음) */
export type GrowthState = {
  calendar: CropCalendar;
  trusses: TrussState[];
  /** 작물 활력 0~100 */
  vitality: number;
  /** 흙 수분 0~100 (30 미만이면 마름, 80 초과면 과습) */
  water: number;
  /** 곁순을 마지막으로 딴 뒤 지난 주 수 */
  suckerWeeks: number;
  /** 최근 날들의 하루 광량 합(mol/㎡) — 흐린 날 판정 기준 (12-23, 예전 저장본엔 없음) */
  lightHistory?: number[];
};

/** 한 주 동안 생육에 일어난 일 (원인 분석·조언·화면 표시에 사용) */
export type GrowthWeekReport = {
  /** 1부터 */
  week: number;
  /** 그 주 생육 단계 이름 (예: "개화·착과기") */
  stage: string;
  /** 낮 30°C 이상 시간 */
  hotHours: number;
  /** 밤 20°C 이상 시간 */
  warmNightHours: number;
  /** 밤 15°C 이하 시간 (생육 느려짐) */
  coolNightHours: number;
  /** 10°C 이하 시간 (생육 정지·기형과) */
  coldHours: number;
  /** 적온(낮 25~28°C, 밤 15~18°C) 시간 */
  goodHours: number;
  /** 낮 습도 70% 이상 시간 */
  humidDayHours: number;
  /** 열과 날 수: 하루 온도차 15℃ 이상 + 낮 습도 70% 이상 4시간 이상 (익을 무렵 화방에 열과) */
  crackDays: number;
  /** 빛이 부족한 날 수 */
  lowLightDays: number;
  /** 활력 변화 */
  vitalityChange: number;
  /** 주 끝 수분 */
  water: number;
  /** 수분이 30 미만이었던 날 수 (시듦 → 활력 −) */
  dryDays: number;
  /** 수분이 80 초과였던 날 수 (익을 무렵 열과 두 배) */
  wetDays: number;
  /** 곁순을 안 딴 지 몇 주째인지 (2주째부터 활력 −) */
  suckerWeeks: number;
  /** 이번 주에 일어난 생육 사건 (예: "3화방 개화", "적심", "1화방 수확") */
  milestones: string[];
  /** 이번 주 피해로 줄어든 예상 수확 열매 수 (원인별) */
  losses: { heat: number; warmNight: number; cold: number; crack: number };
};

/** 작기가 끝난 뒤 생육 결과 (summarize에서 씀) */
export type GrowthResult = {
  /** 피해가 없을 때 거둘 수 있는 열매 수 (포기 1그루 기준) */
  potentialFruits: number;
  /**
   * 피해가 없고 활력 100일 때 수확량(kg, 포기 1그루).
   * 열매 무게 200g·화방당 5개(근거 없는 게임 설정값)에서 나온 게임 안 값이라 화면에 숫자로 보여 주지 않음
   */
  potentialKg: number;
  /** 실제로 딴 열매 수 */
  harvestedFruits: number;
  /** 그중 팔 수 있는 열매(기형과·열과 제외) */
  marketableFruits: number;
  /** 그중 상품(당도·착색 좋은) 열매 */
  premiumFruits: number;
  /**
   * 수확률 % = 거둔 무게 ÷ 피해 없고 활력 100일 때 무게 (무게 비율).
   * 열매 수(착과·기형과·열과)와 크기(활력)를 함께 반영. 비율이라 열매 무게·화방당 열매 수 설정값과 상관없음
   */
  harvestPct: number;
  /**
   * 상품 수확률 % = 상품으로 거둔 무게 ÷ 피해 없고 활력 100일 때 무게 (소수 첫째 자리).
   * 양(착과·크기)과 품질(빛 부족)을 한 숫자로 — 등급 점수의 생육 쪽 값 (12-09)
   */
  premiumHarvestPct: number;
  /** 활력이 낮아(물 부족·곁순·저온) 열매가 작아져 줄어든 수확 % (무게 기준). 12-23부터 고온은 heatSizeLossPct로 따로 */
  sizeLossPct: number;
  /** 열매가 크는 동안 더워(하루 평균 25℃↑, 온도 몫) 열매가 작아져 줄어든 수확 % (무게 기준, 12-23) */
  heatSizeLossPct: number;
  /** 상품 비율 % = 상품 ÷ 팔 수 있는 열매 */
  premiumPct: number;
  /** 포기당 예상 수확량(kg), 열매 크기에 활력 반영. potentialKg처럼 게임 안 값이라 화면에 보여 주지 않음 (점검 스크립트용) */
  yieldKg: number;
  /** 원인별로 잃은 열매 수 */
  lostBy: { heat: number; warmNight: number; cold: number; crack: number; unripe: number };
};
