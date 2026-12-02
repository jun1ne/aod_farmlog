/**
 * 게임 엔진이 주고받는 데이터 모양 (담당: 박서우)
 *
 * 화면(src/screens/)은 이 타입만 보고 엔진을 부릅니다.
 * 모양을 바꾸면 최준원에게 바로 알리고 README의 "데이터 형식"도 함께 고칩니다.
 */

import type { PestState, PestWeekLog } from './pest';

/** 온실 종류: 연동온실 / 단동온실 */
export type GreenhouseType = 'multi' | 'single';

/** 작형: 봄재배(반촉성, 3/16 정식) / 가을재배(억제, 9/9 정식). 'forcing'은 예전 이름(촉성)이 남은 id — 바꿀지는 박서우와 정함 */
export type CropSeason = 'spring' | 'forcing';

/** 판을 시작할 때 고르는 조건 */
export type GameSettings = {
  greenhouse: GreenhouseType;
  season: CropSeason;
  /** 실제 날씨 연도 (예: 2024) */
  year: number;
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
  /** 위기 피해를 얼마나 줄이는지 0~1 (게임 설정값) */
  mitigation: number;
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
  /** 광량 (lux) */
  light: (number | null)[];
  event?: WeekEvent;
};

/** 매주 고르는 할 일 카드 */
export type CardId = 'vent' | 'shade' | 'water' | 'prune' | 'curtain' | 'lighting' | 'pestControl';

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
  event?: { id: string; kind: EventKind; title: string; choiceId: string; mitigation: number };
  /** 그 주에 30°C를 넘은 시간 */
  hotHours: number;
  /** 그 주에 10°C 아래였던 시간 */
  coldHours: number;
  /** 그 주에 습도 90% 이상이었던 시간 */
  humidHours: number;
  /** 물을 너무 많이 준 주 */
  overWatered: boolean;
  /** 그 주 끝 병해충 피해 상태 (src/engine/pest.ts, 담당: 최준원) */
  pest?: PestWeekLog;
};

/** 게임 진행 상태 */
export type GameState = {
  /** 다음에 진행할 주차 (1부터) */
  week: number;
  budget: number;
  /** 작물 활력 0~100 */
  vitality: number;
  /** 수분 0~100 (50 근처가 알맞음) */
  water: number;
  /** 성장 점수 (누적) */
  growth: number;
  /** 착과율 0~1 */
  fruitSet: number;
  /** 병해 위험 0~100 (병해충 계산의 가장 높은 위험 점수) */
  diseaseRisk: number;
  /** 병해충 계산 상태 (첫 주를 진행할 때 만들어짐) */
  pest?: PestState;
  /** 이번 판에 새로 얻은 도감 항목 */
  dex: string[];
  log: WeekLog[];
};

/** 결과 화면 요약 */
export type GameSummary = {
  grade: 'S' | 'A+' | 'A' | 'B+' | 'B' | 'C';
  /** 목표 대비 수확률 % */
  harvestPct: number;
  /** 상품 비율 % */
  qualityPct: number;
  budgetLeft: number;
  budgetUsed: number;
  crisisHandled: number;
  crisisTotal: number;
  /** 수확이 줄어든 주차별 원인 (큰 순) */
  losses: { week: number; kind: EventKind | 'water' | 'pest'; title: string; detail: string; lossPct: number }[];
  /** 얻은 지식 (도감 항목) */
  lessons: string[];
};
