/**
 * 게임 엔진이 주고받는 데이터 모양 (담당: 박서우)
 *
 * 화면(src/screens/)은 이 타입만 보고 엔진을 부릅니다.
 * 모양을 바꾸면 최준원에게 바로 알리고 README의 "데이터 형식"도 함께 고칩니다.
 */

/** 온실 종류: 연동온실 / 단동온실 */
export type GreenhouseType = 'multi' | 'single';

/** 작형: 봄재배(3월 정식) / 촉성재배(9월 정식) */
export type CropSeason = 'spring' | 'forcing';

/** 판을 시작할 때 고르는 조건 */
export type GameSettings = {
  greenhouse: GreenhouseType;
  season: CropSeason;
  /** 실제 날씨 연도 (예: 2024) */
  year: number;
};

/** 실제 데이터에서 뽑은 위기 구간 */
export type WeekEvent = {
  id: string;
  title: string;
  /** 실제 기록 설명 (예: "2024-08-09 ~ 08-20, 12일 연속 최고 35°C 이상") */
  detail: string;
  choices: EventChoice[];
};

export type EventChoice = {
  id: string;
  label: string;
  /** 비용·효과를 한 줄로 */
  summary: string;
  cost: number;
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
  light: (number | null)[];
  event?: WeekEvent;
};

/** 매주 고르는 할 일 카드 */
export type CardId = 'vent' | 'shade' | 'water' | 'prune' | 'curtain' | 'lighting';

export type ActionCard = {
  id: CardId;
  label: string;
  /** 노동력 칸 수 (한 주 최대 3칸) */
  labor: number;
  /** 예산(원) */
  cost: number;
  /** 효과 설명 — 근거는 기획서 6.3 */
  effect: string;
};

/** 한 주를 진행한 기록 (결과 화면의 주차별 원인 분석에 사용) */
export type WeekLog = {
  week: number;
  cards: CardId[];
  eventChoice?: string;
  /** 그 주에 30°C를 넘은 시간 */
  hotHours: number;
  /** 그 주에 10°C 아래였던 시간 */
  coldHours: number;
  note: string;
};

/** 게임 진행 상태 */
export type GameState = {
  /** 다음에 진행할 주차 (1부터) */
  week: number;
  budget: number;
  /** 이번 주 남은 노동력 */
  labor: number;
  /** 작물 활력 0~100 */
  vitality: number;
  /** 성장 점수 (누적) */
  growth: number;
  /** 착과율 0~1 */
  fruitSet: number;
  /** 병해 위험 0~100 */
  diseaseRisk: number;
  log: WeekLog[];
};
