/**
 * 병해충 계산 (담당: 최준원, applyWeek에서 부름)
 *
 * 근거: docs/코드설명/05_병해충_로직_근거.txt (국내 자료 우선), 현재 규칙: 06_병해충_로직_설계.txt
 *
 * 설계
 * - 30분 칸이 이어지는 시간 흐름으로 계산한다. 주를 어떻게 자르든(336칸·48칸 …) 결과가 같도록
 *   이어지는 값(젖음 연속 시간, 적산온도, 하루 집계)은 PestState에 담아 다음 호출로 넘긴다.
 * - 잎 젖음: 센서에 잎 젖음 값이 없어 상대습도 90% 이상인 칸을 젖음으로 본다.
 * - 환경 카드(환기·차광·커튼 등)와 위기 선택은 생육과 같은 "내 온실" 환경(actions.ts adjustEnvironment)으로 받는다
 *   (envAdjusted: true). 행동 카드(곁순·물·방제)만 여기서 따로 계산한다.
 * - 열매가 달린 기간·꽃 피는 기간은 생육 달력(growth.ts computeCalendar)에서 받는다 (createPestState의 calendar).
 * - GAME 표시가 붙은 숫자는 근거 자료가 없는 게임 설정값이다.
 */
import { GROWTH_RULES } from './growth';
import { isNightHour } from './day-night';
import type { CardId, CropCalendar } from './types';

// ───────────────────────── 타입 ─────────────────────────

export type DiseaseId =
  | 'grayMold' // 잿빛곰팡이병
  | 'whiteMold' // 균핵병
  | 'lateBlight' // 잎마름역병
  | 'leafMold' // 잎곰팡이병
  | 'earlyBlight' // 겹무늬병
  | 'powderyMildew' // 흰가루병
  | 'bacterialWilt' // 풋마름병
  | 'rootRot' // 뿌리역병
  | 'mosaic' // 모자이크병 (TMV·ToMV, 작업 전염)
  | 'canker' // 궤양병
  | 'tylcv' // 황화잎말림바이러스 (담배가루이)
  | 'tswv' // 반점위조바이러스 (꽃노랑총채벌레)
  | 'cmv'; // 오이모자이크바이러스 (진딧물)

export type PestId = 'thrips' | 'whitefly' | 'spiderMite' | 'aphid';

export type RiskId = DiseaseId | PestId;

export type RiskLevel = 'safe' | 'caution' | 'danger';

/** 화면에 묶어 보여 줄 위험 유형 (근거 문서 7.7) */
export type RiskType = 'coldHumid' | 'warmHumid' | 'hot' | 'dry' | 'work' | 'vector';

export const RISK_NAME: Record<RiskId, string> = {
  grayMold: '잿빛곰팡이병',
  whiteMold: '균핵병',
  lateBlight: '잎마름역병',
  leafMold: '잎곰팡이병',
  earlyBlight: '겹무늬병',
  powderyMildew: '흰가루병',
  bacterialWilt: '풋마름병',
  rootRot: '뿌리역병',
  mosaic: '모자이크병',
  canker: '궤양병',
  tylcv: '황화잎말림바이러스',
  tswv: '반점위조바이러스',
  cmv: '오이모자이크바이러스',
  thrips: '꽃노랑총채벌레',
  whitefly: '담배가루이',
  spiderMite: '점박이응애',
  aphid: '목화진딧물',
};

export const RISK_TYPE: Record<RiskId, RiskType> = {
  grayMold: 'coldHumid',
  whiteMold: 'coldHumid',
  lateBlight: 'coldHumid',
  leafMold: 'warmHumid',
  earlyBlight: 'warmHumid',
  bacterialWilt: 'hot',
  rootRot: 'hot',
  powderyMildew: 'dry',
  spiderMite: 'dry',
  thrips: 'dry',
  mosaic: 'work',
  canker: 'work',
  tylcv: 'vector',
  tswv: 'vector',
  cmv: 'vector',
  whitefly: 'vector',
  aphid: 'vector',
};

export const RISK_TYPE_NAME: Record<RiskType, string> = {
  coldHumid: '저온다습',
  warmHumid: '중온다습',
  hot: '고온',
  dry: '건조',
  work: '작업 전염',
  vector: '해충 매개',
};

const RISK_IDS = Object.keys(RISK_NAME) as RiskId[];
const PEST_IDS: PestId[] = ['thrips', 'whitefly', 'spiderMite', 'aphid'];

/** 하루 단위로 모으는 값 (자정에 정산) */
type DayAcc = {
  slots: number;
  tempSum: number;
  minTemp: number;
  /** 젖은 칸 수와 그동안 온도 합 (겹무늬병 DSV) */
  wetSlots: number;
  wetTempSum: number;
  /** 잎곰팡이병·흰가루병 좋은 조건 칸 수 */
  leafMoldSlots: number;
  powderySlots: number;
  /** 밤(18~06시) 최저 온도 (균핵병 자낭반 조건) */
  nightMin: number;
  /** 오전(06~10시) 젖은 칸 수 (궤양병) */
  morningWet: number;
  /** 광량 합·값이 있는 칸 수 (흐린 날 판정) */
  lightSum: number;
  lightSlots: number;
  /** 오늘 잎마름역병 감염 횟수 (흐린 날이면 더함) */
  blightInfections: number;
};

export type PestState = {
  /** 지금까지 처리한 칸 수 (0번 칸 = 첫날 00:00) */
  slot: number;
  /** 연속 칸 수 */
  runs: { gray: number; white: number; blight: number };
  day: DayAcc;
  /** 위험 점수 0~100 */
  risk: Record<RiskId, number>;
  /** "위험" 단계였던 날 수 (발생 판정용) */
  dangerDays: Record<RiskId, number>;
  /** 발생한 병해충 (지금 번지고 있는 것. 진정되면 빠짐, 12-23) */
  outbreaks: RiskId[];
  /** 발생한 병해충이 "주의" 아래로 이어진 날 수 (진정 판정용, 예전 저장본엔 없음) */
  calmDays?: Partial<Record<RiskId, number>>;
  /** 겹무늬병 누적 DSV */
  dsvSum: number;
  /** 균핵병: 마지막으로 밤 9~15°C였던 날로부터 지난 날 수 */
  daysSinceCoolNight: number;
  /** 풋마름병: 하루 평균 25°C 이상 연속 일수 */
  hotDayStreak: number;
  /** 뿌리역병: 물 더 주기를 연달아 쓴 횟수 */
  waterStreak: number;
  /** 병 방제를 연달아 쓴 주 수 (12-07, 예전 저장본에는 없음) */
  fungicideStreak?: number;
  /** 해충: 이번 세대 적산온도(일도)와 지난 세대 수 */
  pestDD: Record<PestId, number>;
  generations: Record<PestId, number>;
  /** 첫 칸(0번)의 날짜 YYYY-MM-DD. 있으면 해충이 들어오는 철을 따짐, 없으면 처음부터 다 있다고 봄 */
  startDate: string | null;
  /** 해충이 온실에 들어왔는지 */
  arrived: Record<PestId, boolean>;
  /** 쌓인 피해 (잎·포기·열매) */
  damage: DamageState;
  /** 최근 날들의 하루 광량 합 (흐린 날 판정 기준, 최대 LIGHT_HISTORY_DAYS개). 예전 저장본엔 없을 수 있음 */
  lightHistory?: number[];
  /** 흐린 날로 판정한 날 수 */
  cloudyDays?: number;
  /** 생육 달력에서 받은 열매·꽃 기간 (정식일 = 0번 날). 없으면(예전 저장본·시험) 정식 14일 뒤부터 끝까지 열매, 꽃은 options.flowering */
  crop?: CropWindow;
};

/** 생육 달력에서 병해충 계산에 필요한 날짜만 뽑은 것 (정식일 = 0번 날) */
export type CropWindow = {
  /** 이 날부터 열매가 달려 있음 = 1화방 개화 + 착과 기간 */
  fruitFromDay: number;
  /** 이 날까지 열매가 달려 있음 = 마지막 화방 수확일 (못 익으면 끝까지) */
  fruitToDay: number;
  /** 이 날까지 꽃(시든 꽃 포함)이 있음 = 마지막 화방 개화 + 착과 기간 */
  flowerToDay: number;
};

/** 생육 달력 → 병해충용 날짜. 착과 기간은 생육 로직(GROWTH_RULES.setWindowDays, 7일)과 같게 */
export function cropWindowFromCalendar(calendar: CropCalendar): CropWindow {
  const set = GROWTH_RULES.setWindowDays;
  const first = calendar.trusses[0];
  const last = calendar.trusses[calendar.trusses.length - 1];
  return {
    fruitFromDay: first.flowerDay + set,
    fruitToDay: last.harvestDay ?? Number.MAX_SAFE_INTEGER,
    flowerToDay: last.flowerDay + set,
  };
}

/** 한 번 호출(칸 묶음)에서 생긴 일 — 박 농부 말·원인 설명에 씀 */
export type PestReport = {
  infections: Partial<Record<DiseaseId, number>>;
  newGenerations: Partial<Record<PestId, number>>;
  newOutbreaks: RiskId[];
  /** 이번 묶음에서 진정된 병해충 (12-23) */
  calmed: RiskId[];
  wetHours: number;
  /** 이번 묶음에서 흐린 날로 판정한 날 수 (광량을 넣었을 때만) */
  cloudyDays: number;
  /** 위험 단계 (유형별은 그 유형에서 가장 높은 것) */
  levels: Record<RiskId, RiskLevel>;
  typeLevels: Record<RiskType, RiskLevel>;
  /** 위험 점수가 높은 순 상위 항목 (화면에는 1~2개만) */
  top: { id: RiskId; risk: number; level: RiskLevel }[];
};

export type PestOptions = {
  /** 이 묶음에서 쓴 할 일 카드 */
  cards?: CardId[];
  /** 꽃이 피는 시기인지 (균핵병은 시든 꽃이 감염 자리). state.crop(생육 달력)이 있으면 그 날짜를 따르고 이 값은 안 씀 */
  flowering?: boolean;
  /**
   * temp·humidity가 이미 내 선택(카드·위기 선택)을 더한 환경인지 (actions.ts adjustEnvironment).
   * true면 환경 카드(환기·차광·커튼)를 여기서 다시 적용하지 않음 — 생육과 같은 환경을 쓰는 방식(12-07부터 applyWeek 기본)
   */
  envAdjusted?: boolean;
  /** 습도 처리 (기본: 원래 값 그대로) */
  humidityMode?: HumidityMode;
  /** 30분 간격 광량 (temp와 같은 칸). 주면 잎마름역병 "흐린 날" 조건을 판정, 없으면 판정 안 함 */
  light?: (number | null)[];
  /**
   * 이 묶음에서 흙이 과습했던 날 수 (생육 계산의 흙 수분이 wetAbove를 넘은 날, growWeek report.wetDays).
   * 주면 풋마름병·뿌리역병의 "흙이 젖음"을 이 값으로 판정(SOIL_WET_DAYS일 이상), 없으면 예전처럼 물 더 주기 2주 연속 (12-17)
   */
  soilWetDays?: number;
};

/** 한 주에 흙 과습한 날이 이만큼이면 "흙이 젖은 주"로 봄 (게임 설정값, 12-17) */
const SOIL_WET_DAYS = 3;

/** 습도 처리 방식: 원래 값 그대로 / 정확히 100%인 칸은 센서 포화로 보고 빈 칸 처리 */
export type HumidityMode = 'raw' | 'drop100';

/**
 * 단동온실 습도 100% 칸(2025년 33.5%, 연동은 0%) 처리.
 * 12-02 결정: 원래 값 그대로('raw') 씀. 100%는 밤·5~10월에 몰리고 30°C 이상에선 없으며,
 * 24시간 넘게 이어진 14구간은 모두 파주 ASOS 강수 기간(바깥 습도 93~99%, 일조 거의 0)과 겹침
 * → 센서 상한(100)에 98~100%·결로가 몰린 실제 고습으로 봄. 'drop100'은 비교 시험용으로만 남김
 */
export function cleanHumidity(rh: (number | null)[], mode: HumidityMode = 'raw') {
  return mode === 'drop100' ? rh.map((v) => (v === 100 ? null : v)) : rh.slice();
}

// ───────────────────────── 기준값 ─────────────────────────

/** 젖음 판정 습도 (Sentelhas 2008, 농사로 잎곰팡이병 방제 기준 90%) */
export const WET_RH = 90;
/**
 * 보온 커튼을 친 밤의 젖음 판정 습도 (GAME, 12-07 서우님 확인)
 * 맑은 밤엔 잎이 하늘로 열을 빼앗겨 공기보다 1~2°C 차가워져, 공기 습도 90%만 돼도 잎 표면이 이슬점 아래로 내려감
 * (16°C 공기에서 잎이 1.5°C 차가우면 포화 비율 ≈ 91% → WET_RH 90의 뜻). 커튼은 이 열 손실을 막아 잎이 공기와 거의 같아짐
 * → 잎이 0.5°C만 차갑다고 보면 포화 비율 ≈ 97%. 그래서 커튼 친 밤은 습도 97% 이상일 때만 "잎이 젖음"으로 봄.
 * 공기 습도 자체는 바꾸지 않음 (커튼은 환기도 줄여 공기 습도는 비슷하거나 오를 수 있음)
 */
export const CURTAIN_NIGHT_WET_RH = 97;
const SLOTS_PER_DAY = 48;

/** 위험 단계 경계 (GAME) */
const CAUTION = 40;
const DANGER = 70;
/** "위험"인 날이 이만큼 쌓이면 발생 (渡辺 외 2021: 세 번째 위험 판정 뒤 발생 — 구조만 빌림) */
const OUTBREAK_DANGER_DAYS = 3;
/** 시작 뒤 이 날 수가 지나야 발생 판정 (GAME) — 감염은 쌓이지만 첫 주엔 경고만 보고 대응할 기회를 줌 */
const OUTBREAK_FROM_DAY = 7;
/** 발생한 병해충이 "주의"(40) 아래로 이만큼 이어지면 진정 → 발생 목록에서 뺌 (GAME, 12-23). 발생 판정(위험 3일)과 짝 */
const OUTBREAK_CALM_DAYS = 7;
/** 잎마름역병 감염에 필요한 연속 젖음 칸 수 (6시간, 충남농업기술원 외 2017) */
const BLIGHT_WET_SLOTS = 12;
/** 좋은 조건이 없는 날 위험 점수가 줄어드는 양 (GAME) */
const DAILY_DECAY = 5;

/** 감염 1회당 점수 (GAME, 12-02 파주 2025 시험·카드 시험 뒤 낮춤) */
const INFECTION_POINTS: Partial<Record<DiseaseId, number>> = {
  grayMold: 10,
  whiteMold: 20,
  lateBlight: 10,
  leafMold: 12,
  powderyMildew: 12,
  bacterialWilt: 20,
  rootRot: 25,
  mosaic: 15,
  canker: 20,
};

/**
 * 흐린 날 (잎마름역병 대발생 조건 ③ "하루 중 2/3 이상 흐릴 때", 농사로 토마토 역병 기술자료)
 * 광량 단위가 lux가 아니라 절대값 대신 상대값을 씀: 그날 광량 합 < 최근 28일 하루 광량 합의 상위 10% 값 × 0.5 (GAME)
 * 파주 2025 기상청 일조율 1/3 미만인 날과 대조: 단동 맞힘 75%·헛판정 18%, 연동 62%·13%, 하루 판정 정확 83~85%
 * 최근 날이 7일 안 되면 판정 안 함. 하루 칸의 40칸 이상에 광량이 있어야 그날을 씀
 */
const LIGHT_HISTORY_DAYS = 28;
const LIGHT_HISTORY_MIN = 7;
const LIGHT_MIN_SLOTS = 40;
const CLOUDY_REF_QUANTILE = 0.9;
const CLOUDY_RATIO = 0.5;

/** 겹무늬병 DSV: 위험 시작 35 (TOM-CAST), 마른 날(DSV 0) 줄어드는 양과 쌓이는 상한 (GAME) */
const DSV_DANGER = 35;
const DSV_DRY_DECAY = 2;
const DSV_CAP = 50;

/** 해충 발육: 발육영점(°C)·유효적산온도(일도)·계산 상한(°C) */
const PEST_DEV: Record<PestId, { base: number; dd: number; cap: number; dryOnly: boolean }> = {
  // 충청북도농업기술원: 알~우화 9.5°C·194일도. 30°C 이상은 발육이 더 빨라지지 않음
  thrips: { base: 9.5, dd: 194, cap: 30, dryOnly: true },
  // 담배가루이 발육영점은 국내 자료를 못 찾음. 농사로 30°C 17.9일·적온 27~30°C에 맞춘 GAME 값
  // (base 15°C → 30°C에서 (30-15)×17.9 ≈ 268일도)
  whitefly: { base: 15, dd: 268, cap: 30, dryOnly: false },
  // 가지에서 온도별 점박이응애 발육특성(2008): 12.5°C·80.5일도(알~성충). 농사로: 9°C↓·40°C↑ 지장, 저온다습에 번식 지연
  // 1세대 = 미성숙 기간 × 1.4 (농사로 25°C 1세대 약 9일 ÷ 계산 6.4일, GAME 보정 — 근거 문서 8절 9번)
  spiderMite: { base: 12.5, dd: 80.5 * 1.4, cap: 38, dryOnly: true },
  // 목화진딧물 온도발육과 발육모형: 5.0°C·106.8일도. 32.5°C에선 오히려 느려짐
  aphid: { base: 5.0, dd: 106.8, cap: 30, dryOnly: false },
};
/** 건조를 좋아하는 해충은 습도가 이보다 높으면 발육을 세지 않음 (농사로 점박이응애 최적습도 50~80%) */
const PEST_DRY_RH = 80;
/** 해충 세대 1회당 위험 점수 (GAME) */
const GENERATION_POINTS = 10;
/** 방제 1번에 줄어드는 해충 위험 점수 (GAME) */
const CONTROL_POINTS = 50;

/**
 * 병 방제(살균제) 카드가 듣는 병: 곰팡이·난균(역병) 잎·꽃 병 (12-07 추가)
 * 근거: 농사로·경기도 병해충 예보 — 발생 초기에 계통이 다른 등록약제를 교호 살포. 세균병(풋마름·궤양)·바이러스는 약으로 못 고침
 * 뿌리역병은 흙 속 병이라 뺌 (물 관리로 막음)
 */
const FUNGICIDE_TARGETS: DiseaseId[] = ['grayMold', 'whiteMold', 'lateBlight', 'leafMold', 'earlyBlight', 'powderyMildew'];
/** 병 방제 1번에 줄어드는 병 위험 점수 (GAME, 해충 방제와 같은 크기) */
const FUNGICIDE_POINTS = 50;
/**
 * 방제한 주에는 새 감염 점수·잎 피해가 이만큼만 쌓임 = 약이 잎을 덮어 막는 효과 (GAME)
 * 12-09 0.5 → 0.25 (박서우, 합치기분석 v0.4 문제 C): 약을 안 쳤을 때 피해는 그대로 두고, 잘 관리했을 때 효과를 키움.
 * 단동 최선 관리의 병해충 손실 12~14% → 7~9%, 상품 수확 75~77% → 78~80%. 연동은 변화 없음
 */
const FUNGICIDE_PROTECT = 0.25;
/** 이 주 수 이상 연달아 쓰면 효과가 절반 = 같은 약을 계속 쓰면 잘 안 듣게 됨(약제 저항성, 교호 살포 권장) (GAME) */
const FUNGICIDE_RESIST_STREAK = 3;

/**
 * 해충이 바깥에서 들어오는 달 (이 달들 중 하나에 작기가 걸쳐 있으면 그때부터 온실 안에서 늘어남)
 * - 꽃노랑총채벌레: 시설하우스 3월부터 보이고 4월 중하순 급증 (충청북도농업기술원), 5월부터 본격 발생 (농진청 2026-04)
 * - 점박이응애: 시설 파프리카 4월경부터 증가 (농사로), 토마토 5~6월부터 발생·7~9월 최고 (농사로)
 * - 담배가루이: 5~7월 증가 (농사로·경상국립대)
 * - 목화진딧물: 토마토 5월 하순·6월 하순 발생 (농진청), 가을에 날개 있는 개체가 옮겨 다님 (충청북도농업기술원)
 * 끝 달(10월)은 바깥 활동이 끝나는 때로 잡은 GAME 값
 */
const PEST_ARRIVAL_MONTHS: Record<PestId, number[]> = {
  thrips: [3, 4, 5, 6, 7, 8, 9, 10],
  spiderMite: [4, 5, 6, 7, 8, 9, 10],
  whitefly: [5, 6, 7, 8, 9, 10],
  aphid: [5, 6, 9, 10],
};

/** 하루마다 점수가 줄지 않는 항목 (GAME). 겹무늬병은 DSV로 따로 계산 */
const NO_DECAY = new Set<RiskId>(['earlyBlight', 'thrips', 'whitefly', 'spiderMite', 'aphid']);

/**
 * 바이러스는 "번질 위험"만 줄고 이미 병든 포기(damage.plantBy)는 그대로 남음 (12-03, 바이러스 A안)
 * 원인이 남아 있는 동안은 줄지 않음: 모자이크병 = 그 주에 곁순 따기를 했으면, 매개 바이러스 = 옮기는 해충이 아직 "위험"이면
 * 근거: 식물바이러스병은 치료제가 없어 걸린 포기는 못 고치고, 접촉 작업·매개충을 끊어 더 번지지 않게 하는 것이 대처 (농촌진흥청)
 */
const VIRUS_VECTOR: Partial<Record<RiskId, PestId>> = { tylcv: 'whitefly', tswv: 'thrips', cmv: 'aphid' };

/** 해충 → 옮기는 바이러스 */
const VECTOR_OF: Partial<Record<PestId, DiseaseId>> = { whitefly: 'tylcv', thrips: 'tswv', aphid: 'cmv' };

// ───────────────────────── 계산 도우미 ─────────────────────────

/** 포화수증기압(hPa), Magnus 식 */
function satVapor(t: number) {
  return 6.112 * Math.exp((17.62 * t) / (243.12 + t));
}

/** 같은 수증기량에서 온도만 바뀔 때의 상대습도 */
function rhAfterTemp(rh: number, t: number, t2: number) {
  return Math.max(0, Math.min(100, (rh * satVapor(t)) / satVapor(t2)));
}

/** startDate에서 slot만큼 지난 날의 달(1~12) */
function monthAt(startDate: string, slot: number) {
  const d = new Date(startDate + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + Math.floor(slot / SLOTS_PER_DAY));
  return d.getUTCMonth() + 1;
}

function hourOf(slot: number) {
  return (slot % SLOTS_PER_DAY) / 2;
}

// 밤 18~6시, 낮 6~18시 (12-22 생육·내 온실과 같게 day-night.ts로 통일, 값은 그대로)
const isNight = isNightHour;

function isDaytime(h: number) {
  return !isNightHour(h);
}

/**
 * 할 일 카드를 온도·습도에 반영 (값은 cards.ts 카드 효과와 같게)
 * - 환기: 낮(06~18시) 온도 −3°C, 습도 −8%p
 * - 차광: 낮 온도 −2°C (수증기량은 그대로라 습도는 올라감)
 * - 보온 커튼: 밤 온도 +2°C, 공기 습도는 그대로 (결로 위험↓는 젖음 판정에서 CURTAIN_NIGHT_WET_RH로)
 */
export function applyCardsToClimate(
  temp: (number | null)[],
  rh: (number | null)[],
  startSlot: number,
  cards: CardId[] = [],
) {
  const outT = temp.slice();
  const outH = rh.slice();
  for (let i = 0; i < temp.length; i++) {
    let t = temp[i];
    let h = rh[i];
    if (t == null || h == null) continue;
    const hour = hourOf(startSlot + i);
    if (cards.includes('shade') && isDaytime(hour)) {
      h = rhAfterTemp(h, t, t - 2);
      t -= 2;
    }
    if (cards.includes('curtain') && isNight(hour)) t += 2;
    if (cards.includes('vent') && isDaytime(hour)) {
      t -= 3;
      h = Math.max(0, h - 8);
    }
    outT[i] = t;
    outH[i] = h;
  }
  return { temp: outT, humidity: outH };
}

/**
 * 겹무늬병 하루 DSV (Madden, Pennypacker, McNab 1978, FAST Dew Model)
 * 13~17°C 줄은 원문에 DSV 4 칸이 없어 최대 3
 */
export function dailyDSV(wetHours: number, meanTemp: number) {
  const rows: [number, number, number[]][] = [
    [13, 17, [6, 15, 20]], // 0~6h:0, 7~15:1, 16~20:2, 21+:3
    [18, 20, [3, 8, 15, 22]],
    [21, 25, [2, 5, 12, 20]],
    [26, 29, [3, 8, 15, 22]],
  ];
  const t = Math.round(meanTemp);
  const row = rows.find(([lo, hi]) => t >= lo && t <= hi);
  if (!row) return 0;
  const limits = row[2];
  let dsv = 0;
  for (const lim of limits) if (wetHours > lim) dsv++;
  return dsv;
}

/** 분위수 (선형 보간, 값이 오름차순이 아니어도 됨) */
function quantile(values: number[], q: number) {
  const v = values.slice().sort((a, b) => a - b);
  const pos = (v.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return v[lo] + (v[hi] - v[lo]) * (pos - lo);
}

function levelOf(risk: number): RiskLevel {
  if (risk >= DANGER) return 'danger';
  if (risk >= CAUTION) return 'caution';
  return 'safe';
}

const LEVEL_RANK: Record<RiskLevel, number> = { safe: 0, caution: 1, danger: 2 };

function emptyDay(): DayAcc {
  return {
    slots: 0,
    tempSum: 0,
    minTemp: Infinity,
    wetSlots: 0,
    wetTempSum: 0,
    leafMoldSlots: 0,
    powderySlots: 0,
    nightMin: Infinity,
    morningWet: 0,
    lightSum: 0,
    lightSlots: 0,
    blightInfections: 0,
  };
}

function zeroRecord<K extends string>(keys: readonly K[]) {
  return Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;
}

// ───────────────────────── 시작 상태 ─────────────────────────

/**
 * startDate: 첫 칸의 날짜(YYYY-MM-DD). 주면 해충이 들어오는 철을 따짐
 * calendar: 생육 달력. 주면 열매가 달린 기간(열매 썩음)·꽃 피는 기간(균핵병)을 화방 날짜로 정함
 */
export function createPestState(startDate: string | null = null, calendar?: CropCalendar): PestState {
  return {
    slot: 0,
    runs: { gray: 0, white: 0, blight: 0 },
    day: emptyDay(),
    risk: zeroRecord(RISK_IDS),
    dangerDays: zeroRecord(RISK_IDS),
    outbreaks: [],
    dsvSum: 0,
    daysSinceCoolNight: 99,
    hotDayStreak: 0,
    waterStreak: 0,
    fungicideStreak: 0,
    pestDD: zeroRecord(PEST_IDS),
    generations: zeroRecord(PEST_IDS),
    startDate,
    arrived: Object.fromEntries(PEST_IDS.map((p) => [p, startDate == null])) as Record<PestId, boolean>,
    damage: createDamageState(),
    lightHistory: [],
    cloudyDays: 0,
    ...(calendar ? { crop: cropWindowFromCalendar(calendar) } : {}),
  };
}

// ───────────────────────── 본 계산 ─────────────────────────

/**
 * 칸 묶음 하나를 진행한다. 몇 칸이든 넣을 수 있고, 이어지는 값은 돌려받은 state로 넘긴다.
 * 할 일 카드(cards)는 이 묶음 전체에 적용된다.
 */
export function assessPests(
  prev: PestState,
  temp: (number | null)[],
  humidity: (number | null)[],
  options: PestOptions = {},
): { state: PestState; report: PestReport } {
  const cards = options.cards ?? [];
  const s: PestState = structuredClone(prev);
  const infections: Partial<Record<DiseaseId, number>> = {};
  const newGenerations: Partial<Record<PestId, number>> = {};
  const outbreaksBefore = new Set(s.outbreaks);
  const cloudyBefore = s.cloudyDays ?? 0;
  let wetSlotsTotal = 0;

  const addRisk = (id: RiskId, pts: number) => {
    s.risk[id] = Math.max(0, Math.min(100, s.risk[id] + pts));
  };
  // 병 방제: 연달아 쓴 주 수에 따라 효과 (3주째부터 절반), 방제한 주에는 감염 점수가 덜 쌓임
  // 병 방제(살균제) 카드 (12-07 서우님 확인 후 카드 목록에 추가)
  s.fungicideStreak = cards.includes('fungicide') ? (s.fungicideStreak ?? 0) + 1 : 0;
  const sprayPower = s.fungicideStreak === 0 ? 0 : s.fungicideStreak >= FUNGICIDE_RESIST_STREAK ? 0.5 : 1;
  const protect = (id: RiskId) => (sprayPower && FUNGICIDE_TARGETS.includes(id as DiseaseId) ? 1 - (1 - FUNGICIDE_PROTECT) * sprayPower : 1);
  const infect = (id: DiseaseId, times = 1) => {
    infections[id] = (infections[id] ?? 0) + times;
    addRisk(id, (INFECTION_POINTS[id] ?? 0) * times * protect(id));
  };

  // ── 행동 규칙: 묶음마다 한 번 ──
  if (cards.includes('prune')) {
    // 농사로: TMV는 눈따기 등 작업 때 접촉 전염 (점수는 GAME)
    infect('mosaic');
    // 아랫잎 따기: 병든 아랫잎을 걷어 내 잎 피해 비율이 줄어듦 (12-08)
    // 근거: 농촌진흥청 — 잎마름역병·잎곰팡이병은 "병든 잎과 줄기는 일찍 제거"(시설 관리). 걷어 내는 비율은 GAME
    for (const id of Object.keys(s.damage.leafBy) as RiskId[]) s.damage.leafBy[id] = (s.damage.leafBy[id] ?? 0) * (1 - PRUNE_LEAF_REMOVE);
  }
  s.waterStreak = cards.includes('water') ? s.waterStreak + 1 : 0;
  // 흙이 젖은 주: 생육의 흙 수분을 받으면 그 값으로, 없으면 물 더 주기 2주 연속 (12-17)
  const soilWet = options.soilWetDays != null ? options.soilWetDays >= SOIL_WET_DAYS : s.waterStreak >= 2;
  if (soilWet) {
    // 뿌리역병: 흙에 물이 고일 때 (UC IPM, 경상국립대 — 연달아 2번은 GAME)
    infect('rootRot');
  }
  if (cards.includes('pestControl')) {
    // 해충 방제 카드: 해충 밀도·이번 세대 진행을 줄임. 이미 옮은 바이러스는 그대로 (농사로: 바이러스는 치료 약 없음)
    for (const p of PEST_IDS) {
      addRisk(p, -CONTROL_POINTS);
      s.pestDD[p] = 0;
    }
  }
  if (sprayPower) {
    // 병 방제 카드: 곰팡이·역병 점수를 줄임. 겹무늬병은 누적 DSV를 같은 비율만큼 줄임 (점수 = DSV ÷ 35 × 70)
    for (const id of FUNGICIDE_TARGETS) addRisk(id, -FUNGICIDE_POINTS * sprayPower);
    s.dsvSum = Math.max(0, s.dsvSum - ((FUNGICIDE_POINTS * sprayPower) / DANGER) * DSV_DANGER);
  }

  const curtainOn = cards.includes('curtain');
  const cleaned = cleanHumidity(humidity, options.humidityMode);
  const climate = options.envAdjusted
    ? { temp: temp.slice(), humidity: cleaned }
    : applyCardsToClimate(temp, cleaned, s.slot, cards);

  for (let i = 0; i < climate.temp.length; i++) {
    const t = climate.temp[i];
    const h = climate.humidity[i];
    const hour = hourOf(s.slot);
    // 광량은 카드와 상관없이 그날 하늘을 보는 값이라 원래 값 그대로, 온도·습도가 빈 칸이어도 셈
    const lux = options.light?.[i];
    if (lux != null) {
      s.day.lightSum += lux;
      s.day.lightSlots++;
    }
    if (s.startDate && s.slot % SLOTS_PER_DAY === 0) {
      const m = monthAt(s.startDate, s.slot);
      for (const p of PEST_IDS) if (!s.arrived[p] && PEST_ARRIVAL_MONTHS[p].includes(m)) s.arrived[p] = true;
    }

    if (t == null || h == null) {
      // 센서가 빈 칸: 연속 시간을 끊는다
      s.runs = { gray: 0, white: 0, blight: 0 };
    } else {
      // 커튼 친 밤은 잎이 덜 차가워져 결로가 덜 맺힘 (공기 습도는 그대로, CURTAIN_NIGHT_WET_RH)
      const wet = h >= (curtainOn && isNight(hour) ? CURTAIN_NIGHT_WET_RH : WET_RH);
      if (wet) wetSlotsTotal++;

      // 잿빛곰팡이병: 젖음 + 15~24°C가 5시간(10칸) 이어지면 감염 1회. 28°C 이상이면 끊음
      // (농사로 기술자료: 감염 최적 18~24°C·5시간, 28°C↑ 억제 / 농사로 현장: 15~20°C 발생 잘됨)
      if (t >= 28) s.runs.gray = 0;
      else if (wet && t >= 15 && t <= 24) {
        s.runs.gray++;
        if (s.runs.gray >= 10) {
          infect('grayMold');
          s.runs.gray = 0;
        }
      } else s.runs.gray = 0;

      // 균핵병: 젖음 + 15~25°C가 16시간(32칸) 연속, 최근 7일 안에 밤 9~15°C, 꽃 피는 시기
      // (농사로·경상국립대 15~25°C / UC IPM 16~72시간 연속 젖음, 자낭반 9~15°C)
      if (wet && t >= 15 && t <= 25) {
        s.runs.white++;
        const flowering = s.crop ? Math.floor(s.slot / SLOTS_PER_DAY) <= s.crop.flowerToDay : options.flowering;
        if (s.runs.white >= 32 && s.daysSinceCoolNight <= 7 && flowering) {
          infect('whiteMold');
          s.runs.white = 0;
        }
      } else s.runs.white = 0;

      // 잎마름역병: 밤에 젖음 + 10~25°C가 6시간(12칸) 이어지면 감염 1회, 젖음이 끊길 때까지는 다시 세지 않음 (12-08 고침)
      // 근거: 충남농업기술원 외 2017(한국국제농업개발학회지 29(4)) — 엽면 습윤 6시간·15~20°C에서 발병, 10°C·25°C에서도 발병, 30°C는 16시간에도 없음
      //       농사로 기술자료 대발생 조건 ①② (밤 결로·저온다습). 전에는 4시간마다 한 번씩 거듭 셌음 → 젖은 밤 하나 = 감염 1회로
      if (isNight(hour) && wet && t >= 10 && t <= 25) {
        s.runs.blight++;
        if (s.runs.blight === BLIGHT_WET_SLOTS) {
          infect('lateBlight');
          s.day.blightInfections++;
        }
      } else s.runs.blight = 0;

      // 하루 집계
      const d = s.day;
      d.slots++;
      d.tempSum += t;
      d.minTemp = Math.min(d.minTemp, t);
      if (wet) {
        d.wetSlots++;
        d.wetTempSum += t;
      }
      // 잎곰팡이병: 습도 90% 이상 + 20~25°C (농사로 D00001533)
      if (h >= 90 && t >= 20 && t <= 25) d.leafMoldSlots++;
      // 흰가루병: 습도 60~80% + 20~28°C (농사로 D00001534·경상국립대·농진청 인용 기사)
      if (h >= 60 && h <= 80 && t >= 20 && t <= 28) d.powderySlots++;
      if (isNight(hour)) d.nightMin = Math.min(d.nightMin, t);
      if (hour >= 6 && hour < 10 && wet) d.morningWet++;

      // 해충 적산온도 (30분 칸 = 1/48일)
      for (const p of PEST_IDS) {
        if (!s.arrived[p]) continue;
        const dev = PEST_DEV[p];
        if (dev.dryOnly && h > PEST_DRY_RH) continue;
        const dd = Math.max(0, Math.min(t, dev.cap) - dev.base) / SLOTS_PER_DAY;
        s.pestDD[p] += dd;
        if (s.pestDD[p] >= dev.dd) {
          s.pestDD[p] -= dev.dd;
          s.generations[p]++;
          newGenerations[p] = (newGenerations[p] ?? 0) + 1;
          addRisk(p, GENERATION_POINTS);
          const virus = VECTOR_OF[p];
          // 매개 바이러스: 해충이 "위험" 단계로 많을 때부터 옮음 (GAME)
          if (virus && s.risk[p] >= DANGER) addRisk(virus, GENERATION_POINTS);
        }
      }
    }

    s.slot++;
    if (s.slot % SLOTS_PER_DAY === 0) endOfDay(s, cards, infect, protect('earlyBlight'), soilWet);
  }

  // ── 보고 ──
  const levels = Object.fromEntries(RISK_IDS.map((id) => [id, levelOf(s.risk[id])])) as Record<RiskId, RiskLevel>;
  const typeLevels = Object.fromEntries(
    (Object.keys(RISK_TYPE_NAME) as RiskType[]).map((ty) => [
      ty,
      RISK_IDS.filter((id) => RISK_TYPE[id] === ty).reduce<RiskLevel>(
        (best, id) => (LEVEL_RANK[levels[id]] > LEVEL_RANK[best] ? levels[id] : best),
        'safe',
      ),
    ]),
  ) as Record<RiskType, RiskLevel>;
  const top = RISK_IDS.filter((id) => s.risk[id] > 0)
    .sort((a, b) => s.risk[b] - s.risk[a])
    .slice(0, 3)
    .map((id) => ({ id, risk: Math.round(s.risk[id]), level: levels[id] }));

  return {
    state: s,
    report: {
      infections,
      newGenerations,
      newOutbreaks: s.outbreaks.filter((id) => !outbreaksBefore.has(id)),
      calmed: [...outbreaksBefore].filter((id) => !s.outbreaks.includes(id)),
      wetHours: wetSlotsTotal / 2,
      cloudyDays: (s.cloudyDays ?? 0) - cloudyBefore,
      levels,
      typeLevels,
      top,
    },
  };
}

/** 자정 정산: 하루 단위 병(겹무늬·잎곰팡이·흰가루·풋마름·궤양), 점수 감소, 발생 판정 */
function endOfDay(s: PestState, cards: CardId[], infect: (id: DiseaseId, times?: number) => void, blightProtect = 1, soilWet = false) {
  const d = s.day;
  const todayInfected = new Set<RiskId>();
  const mark = (id: DiseaseId, times = 1) => {
    infect(id, times);
    todayInfected.add(id);
  };

  if (d.slots > 0) {
    const mean = d.tempSum / d.slots;

    // 겹무늬병: DSV 누적 35에서 위험 (TOM-CAST, UConn IPM). 마른 날은 조금씩 줄고 상한까지만 쌓임 (GAME)
    const wetHours = d.wetSlots / 2;
    // 병 방제한 주에는 그날 DSV가 덜 쌓임 (blightProtect)
    const dsv = (wetHours > 0 ? dailyDSV(wetHours, d.wetTempSum / d.wetSlots) : 0) * blightProtect;
    s.dsvSum = dsv > 0 ? Math.min(DSV_CAP, s.dsvSum + dsv) : Math.max(0, s.dsvSum - DSV_DRY_DECAY);
    s.risk.earlyBlight = Math.min(100, (s.dsvSum / DSV_DANGER) * DANGER);
    if (dsv > 0) todayInfected.add('earlyBlight');

    // 잎곰팡이병·흰가루병: 좋은 조건이 하루 6시간(12칸) 이상이면 감염 1회 (시간 기준은 GAME)
    if (d.leafMoldSlots >= 12) mark('leafMold');
    if (d.powderySlots >= 12) mark('powderyMildew');

    // 균핵병 자낭반 조건: 밤 최저 9~15°C
    s.daysSinceCoolNight = d.nightMin >= 9 && d.nightMin <= 15 ? 0 : s.daysSinceCoolNight + 1;

    // 풋마름병: 하루 평균 25°C 이상이 3일 이어지고 흙이 젖은 주 (경상국립대 적온 25~30°C, 흙 수분 많을 때)
    // 12-17 고침: 전에는 물 준 주면 다 걸려서, 평소 물 주기만 해도 여름 정식 작기(사천·김제 장기재배 등)에
    // 포기 절반이 6주 만에 시들었음 → 흙이 실제로 과습한 주(soilWet, 뿌리역병과 같은 기준)만
    s.hotDayStreak = mean >= 25 ? s.hotDayStreak + 1 : 0;
    if (s.hotDayStreak >= 3 && soilWet) mark('bacterialWilt');

    // 궤양병: 이슬 있는 오전(2시간 이상 젖음)에 곁순 따기, 하루 평균 20~30°C (경상국립대 적온 25~27°C, 한여름 진전 없음)
    if (cards.includes('prune') && d.morningWet >= 4 && mean >= 20 && mean <= 30) mark('canker');
  }

  // 흐린 날: 잎마름역병 대발생 조건 ①②③이 겹친 날이라 그날 감염을 한 번 더 셈 (곱절은 GAME)
  if (d.lightSlots >= LIGHT_MIN_SLOTS) {
    const hist = s.lightHistory ?? [];
    if (hist.length >= LIGHT_HISTORY_MIN && d.lightSum < quantile(hist, CLOUDY_REF_QUANTILE) * CLOUDY_RATIO) {
      s.cloudyDays = (s.cloudyDays ?? 0) + 1;
      if (d.blightInfections > 0) mark('lateBlight', d.blightInfections);
    }
    s.lightHistory = [...hist, d.lightSum].slice(-LIGHT_HISTORY_DAYS);
  }

  for (const id of RISK_IDS) {
    // 줄어들지 않는 것: 겹무늬병(DSV 누적), 해충(방제 수단 없이는 밀도가 안 줄어듦)
    if (NO_DECAY.has(id)) continue;
    // 바이러스: 원인이 남아 있으면 줄지 않음 (위 VIRUS_VECTOR 설명)
    if (id === 'mosaic' && cards.includes('prune')) continue;
    const vector = VIRUS_VECTOR[id];
    if (vector && s.risk[vector] >= DANGER) continue;
    if (!todayInfected.has(id)) s.risk[id] = Math.max(0, s.risk[id] - DAILY_DECAY);
  }
  const canOutbreak = s.slot >= OUTBREAK_FROM_DAY * SLOTS_PER_DAY;
  for (const id of RISK_IDS) {
    if (canOutbreak && s.risk[id] >= DANGER) {
      s.dangerDays[id]++;
      if (s.dangerDays[id] >= OUTBREAK_DANGER_DAYS && !s.outbreaks.includes(id)) s.outbreaks.push(id);
    }
  }
  // 진정 (12-23): 방제·환경 개선으로 점수가 "주의" 아래로 일주일 이어지면 더는 번지지 않는 것으로 봄.
  // 이미 생긴 잎 피해는 새 잎으로 줄고, 바이러스·시든 포기는 그대로 남음(치료 약 없음)
  const calm = (s.calmDays ??= {});
  for (const id of [...s.outbreaks]) {
    calm[id] = s.risk[id] < CAUTION ? (calm[id] ?? 0) + 1 : 0;
    if ((calm[id] ?? 0) >= OUTBREAK_CALM_DAYS) {
      s.outbreaks = s.outbreaks.filter((x) => x !== id);
      s.dangerDays[id] = 0;
      calm[id] = 0;
    }
  }
  updateDamage(s, blightProtect);
  s.day = emptyDay();
}

// ───────────────────────── 수확·상품성 피해 ─────────────────────────
//
// 피해는 "위험 단계 → 피해가 쌓임 → 덜 자람 → 그만큼 덜 거둠" 순서로 하루씩 계산한다 (endOfDay → updateDamage).
//  1) 잎 피해율(%): 잎 병·잎 해충이 위험할수록 늘고, 새 잎이 나오면서 비율이 줄어듦
//     → 그날 성장 = 1 − leafYieldLoss(잎 피해율)
//        근거: 서울대 2004 농림부 보고서 "오이·고추·토마토 주요 해충 경제적 피해수준" — 토마토 잎 인위 피해 5% → 수확 무게 약 13%,
//        20% → 약 30% 감소, 당도·외형 차이 없음 (잎 면적 6~9% 손실 ≈ 과실 무게 약 10% 손실)
//  2) 감염·시든 포기 비율(%): 바이러스에 걸린 포기는 생장점이 멈춰 거의 안 자라고(초기 감염 수량 90%↑ 감소, 국내 관찰),
//     풋마름병·뿌리역병으로 시든 포기는 더 자라지 않음
//     크기 확인: 경기 광주 시설토마토 TYLCV·ToCV 복합감염률 10%↑마다 405.4kg/10a 감소
//  3) 열매 썩음(%): 열매가 달려 있는 동안(생육 달력: 1화방 개화 + 7일 ~ 마지막 화방 수확일) 잿빛곰팡이병 등이
//     그날 자란 열매 일부를 썩게 함 → 수확 감소. 달력이 없으면 정식 14일 뒤부터 끝까지
//  4) 열매 흠(%): 총채벌레 흉터·가루이 그을음·바이러스 기형과 → 거두긴 하지만 상품 비율 감소
// 수확 = 날마다 (성장 × (1 − 썩음))의 평균, 상품 비율 감소 = 날마다 흠의 평균 (날마다 같은 무게로 봄 — 단순화)
// 게임 설정값(GAME): 위험 단계에서 하루에 늘어나는 피해 크기, 새 잎으로 줄어드는 속도

export type DamageState = {
  /** 병해충별 잎 피해율(%) — 합이 전체 잎 피해율 */
  leafBy: Partial<Record<RiskId, number>>;
  /** 병해충별 감염(바이러스)·시든 포기 비율(%) */
  plantBy: Partial<Record<RiskId, number>>;
  /** 지금까지 날 수, 거둘 몫 합, 흠 합 */
  days: number;
  yieldSum: number;
  blemishSum: number;
  /** 병해충별로 잃은 수확 몫 합 (원인 분석용) */
  lossBy: Partial<Record<RiskId, number>>;
  /** 병해충별 잎 피해·포기 피해 최고값(%), 처음 피해가 생긴 날 */
  peakBy: Partial<Record<RiskId, number>>;
  firstDayBy: Partial<Record<RiskId, number>>;
};

export function createDamageState(): DamageState {
  return { leafBy: {}, plantBy: {}, days: 0, yieldSum: 0, blemishSum: 0, lossBy: {}, peakBy: {}, firstDayBy: {} };
}

/** "주의" 단계는 "위험"의 이만큼 (GAME) */
const CAUTION_SHARE = 0.25;

/**
 * 위험 단계에서 하루에 늘어나는 잎 피해율(%p) (GAME — 피해 양상 근거만 있음)
 * - 잎마름역병: 역병 계열 "1~2주 만에 전 포장 황폐화" → 가장 빠름
 * - 잎곰팡이병: 아래 잎부터 위로 번짐(농사로), 잎에만 증상 / 점박이응애: 잎 즙을 빨아 갈변
 * - 흰가루병·겹무늬병·잿빛곰팡이병(잎)·균핵병: 잎 일부 / 총채벌레·가루이(그을음)·진딧물: 직접 피해는 작음
 */
export const LEAF_RATE: Partial<Record<RiskId, number>> = {
  lateBlight: 1,
  leafMold: 1,
  spiderMite: 1,
  powderyMildew: 0.5,
  earlyBlight: 0.3,
  grayMold: 0.3,
  whiteMold: 0.3,
  thrips: 0.3,
  whitefly: 0.3,
  aphid: 0.2,
};

/**
 * 새 잎이 나오며 피해 비율이 줄어드는 하루 비율
 * 토마토는 화방 사이에 잎 3장씩 나오고(제주 농업기술원), 화방이 주 1개쯤 생기며 아래 잎을 따 주므로
 * 포기에 잎 약 18장을 둔다고 보면 한 주에 1/6이 새 잎 → 하루 1/42 (GAME)
 */
const NEW_LEAF_PER_DAY = 1 / 42;
/** 아랫잎 따기 한 번에 걷어 내는 병든 잎 비율 (GAME, 12-08) */
const PRUNE_LEAF_REMOVE = 0.3;

/** 잎 피해율(%) → 그날 성장 감소(0~1). 서울대 2004: (0,0) (5,13) (20,30), 20% 넘으면 같은 기울기로 늘리되 90%까지 */
export function leafYieldLoss(leafPct: number) {
  const x = Math.max(0, leafPct);
  const pct = x <= 5 ? x * (13 / 5) : x <= 20 ? 13 + (x - 5) * (17 / 15) : 30 + (x - 20) * (17 / 15);
  return Math.min(90, pct) / 100;
}

/**
 * 위험 단계에서 하루에 새로 걸리거나 시드는 포기 비율(%p, 남은 건강한 포기 기준)과 그 포기가 덜 자라는 정도(0~1) (비율은 GAME)
 * - 바이러스 3종: 생장점 멈춤, 초기 감염 수량 90%↑ 감소(국내 관찰) → 0.9
 * - 모자이크병(TMV): 생육 억제가 바이러스 3종보다 약함 → 0.5 (GAME)
 * - 풋마름병·뿌리역병: 포기가 시듦 → 1
 */
export const PLANT_RATE: Partial<Record<RiskId, { rate: number; loss: number }>> = {
  tylcv: { rate: 1, loss: 0.9 },
  tswv: { rate: 1, loss: 0.9 },
  cmv: { rate: 1, loss: 0.9 },
  mosaic: { rate: 1, loss: 0.5 },
  bacterialWilt: { rate: 2, loss: 1 },
  rootRot: { rate: 1, loss: 1 },
};

/** 위험 단계에서 그날 자란 열매 중 썩는 비율(%) — 잿빛곰팡이병 과실 무름(농사로) 등 (GAME) */
export const FRUIT_ROT: Partial<Record<RiskId, number>> = {
  grayMold: 2,
  lateBlight: 2,
  whiteMold: 3,
  canker: 3,
  earlyBlight: 1,
};
/** 생육 달력이 없을 때 열매가 달리기 시작하는 날 (정식 때 첫 꽃 1할 개화 → 약 2주 뒤 착과, GAME) */
const FRUIT_FROM_DAY = 14;

/** 위험 단계에서 그날 열매에 흠이 생기는 비율(%) — 총채벌레 흉터, 가루이 그을음 (GAME). 바이러스 포기의 열매는 기형과로 봄 */
export const BLEMISH: Partial<Record<RiskId, number>> = { thrips: 3, whitefly: 3 };
const VIRUS_IDS: RiskId[] = ['tylcv', 'tswv', 'cmv', 'mosaic'];

const sumOf = (r: Partial<Record<RiskId, number>>) => Object.values(r).reduce<number>((a, b) => a + (b ?? 0), 0);

/** 하루 피해 갱신 (endOfDay에서 부름) */
function updateDamage(s: PestState, sprayProtect = 1) {
  const dmg = s.damage;
  // 병 방제한 주: 약이 듣는 병은 병반이 덜 번짐 (sprayProtect = 그 주 FUNGICIDE_PROTECT 효과, 12-08)
  const level = (id: RiskId) =>
    (s.risk[id] >= DANGER ? 1 : s.risk[id] >= CAUTION ? CAUTION_SHARE : 0) * (FUNGICIDE_TARGETS.includes(id as DiseaseId) ? sprayProtect : 1);
  const touch = (id: RiskId, v: number) => {
    dmg.peakBy[id] = Math.max(dmg.peakBy[id] ?? 0, v);
    dmg.firstDayBy[id] ??= dmg.days + 1;
  };

  // 1) 잎: 새 잎으로 비율이 줄고, 위험한 병해충만큼 늘어남 (전체 95% 상한)
  for (const id of Object.keys(dmg.leafBy) as RiskId[]) dmg.leafBy[id] = (dmg.leafBy[id] ?? 0) * (1 - NEW_LEAF_PER_DAY);
  for (const [id, rate] of Object.entries(LEAF_RATE) as [RiskId, number][]) {
    const add = rate * level(id);
    if (add <= 0) continue;
    const room = Math.max(0, 95 - sumOf(dmg.leafBy));
    dmg.leafBy[id] = (dmg.leafBy[id] ?? 0) + Math.min(add, room);
    touch(id, dmg.leafBy[id] ?? 0);
  }
  // 2) 포기: 남은 건강한 포기 중에서 새로 걸림
  for (const [id, p] of Object.entries(PLANT_RATE) as [RiskId, { rate: number }][]) {
    const add = p.rate * level(id);
    if (add <= 0) continue;
    const healthy = Math.max(0, 100 - sumOf(dmg.plantBy));
    dmg.plantBy[id] = (dmg.plantBy[id] ?? 0) + (add * healthy) / 100;
    touch(id, dmg.plantBy[id] ?? 0);
  }

  // 3) 그날 성장, 열매 썩음, 손실 원인 나누기
  const leafPct = sumOf(dmg.leafBy);
  const leafLoss = leafYieldLoss(leafPct);
  const plantParts = (Object.entries(dmg.plantBy) as [RiskId, number][]).map(
    ([id, v]) => [id, (v / 100) * (PLANT_RATE[id]?.loss ?? 0)] as [RiskId, number],
  );
  const plantLoss = Math.min(1, plantParts.reduce((a, [, v]) => a + v, 0));
  const growth = Math.max(0, (1 - leafLoss) * (1 - plantLoss));
  const rotBy: [RiskId, number][] = [];
  // dmg.days = 지금 끝난 날의 번호 (정식일 = 0)
  const fruitOn = s.crop ? dmg.days >= s.crop.fruitFromDay && dmg.days <= s.crop.fruitToDay : dmg.days + 1 > FRUIT_FROM_DAY;
  if (fruitOn) {
    for (const [id, r] of Object.entries(FRUIT_ROT) as [RiskId, number][]) {
      const v = (r * level(id)) / 100;
      if (v > 0) {
        rotBy.push([id, v]);
        touch(id, dmg.leafBy[id] ?? 0);
      }
    }
  }
  const rot = Math.min(0.5, rotBy.reduce((a, [, v]) => a + v, 0));
  const harvest = growth * (1 - rot);
  const lost = 1 - harvest;
  if (lost > 0) {
    // 원인별 몫: 잎(병해충별 잎 피해 비율대로) · 포기 · 썩음의 크기에 비례해 나눔
    const parts: [RiskId, number][] = [...plantParts, ...rotBy];
    if (leafPct > 0) for (const [id, v] of Object.entries(dmg.leafBy) as [RiskId, number][]) parts.push([id, leafLoss * (v / leafPct)]);
    const total = parts.reduce((a, [, v]) => a + v, 0);
    if (total > 0) for (const [id, v] of parts) dmg.lossBy[id] = (dmg.lossBy[id] ?? 0) + (lost * v) / total;
  }

  // 4) 흠: 총채벌레·가루이 + 바이러스 포기의 기형과
  let blemish = VIRUS_IDS.reduce((a, id) => a + (dmg.plantBy[id] ?? 0), 0) / 100;
  for (const [id, b] of Object.entries(BLEMISH) as [RiskId, number][]) blemish += (b * level(id)) / 100;

  dmg.days++;
  dmg.yieldSum += harvest;
  dmg.blemishSum += Math.min(1, blemish);
}

/** 지금까지 병해충 때문에 줄어든 수확 %, 상품 비율 %p, 지금 잎 피해·감염 포기 % */
export function pestDamageSummary(state: PestState) {
  const d = state.damage;
  const days = Math.max(1, d.days);
  return {
    harvestLossPct: d.days ? (1 - d.yieldSum / days) * 100 : 0,
    qualityLossPct: d.days ? (d.blemishSum / days) * 100 : 0,
    leafPct: sumOf(d.leafBy),
    plantPct: sumOf(d.plantBy),
  };
}

/** 원인 분석용: 병해충별 잃은 수확 %(큰 순). kind = 어떤 길로 피해를 줬는지 */
export function pestLossCauses(state: PestState) {
  const d = state.damage;
  const days = Math.max(1, d.days);
  return (Object.entries(d.lossBy) as [RiskId, number][])
    .map(([id, v]) => ({
      id,
      lossPct: (v / days) * 100,
      peak: d.peakBy[id] ?? 0,
      firstDay: d.firstDayBy[id] ?? 1,
      kind: (PLANT_RATE[id] ? 'plant' : LEAF_RATE[id] ? 'leaf' : 'fruit') as 'plant' | 'leaf' | 'fruit',
    }))
    .sort((a, b) => b.lossPct - a.lossPct);
}

/** 한 주 기록용 (WeekLog.pest) */
export type PestWeekLog = {
  /** 주 끝 잎 피해율 %, 감염·시든 포기 % */
  leafPct: number;
  plantPct: number;
  /** 이번 주 새로 발생한 병해충 */
  outbreaks: RiskId[];
};

export function pestWeekLog(state: PestState, report: PestReport): PestWeekLog {
  const sum = pestDamageSummary(state);
  return { leafPct: sum.leafPct, plantPct: sum.plantPct, outbreaks: report.newOutbreaks };
}

/** 화면용: 위험 점수가 "주의" 이상인 병해충, 높은 순 */
export function riskyPests(state: PestState, limit = 2) {
  return RISK_IDS.filter((id) => state.risk[id] >= CAUTION)
    .sort((a, b) => state.risk[b] - state.risk[a])
    .slice(0, limit)
    .map((id) => ({ id, name: RISK_NAME[id], level: levelOf(state.risk[id]) }));
}

// ───────────────────────── 멘토 박 농부 조언 ─────────────────────────

/**
 * 박 농부 말 (12-03 사용자 "정답을 알려 주는 느낌" → 단계별로 조금씩)
 * - see    주의: 온실·작물에서 보이는 것만 (병 이름·해결책 없음, 플레이어가 추리)
 * - cause  위험: 병 이름 + 원인 하나 (해결책 없음)
 * - 발생 뒤: "번졌어요!" + 원인 + 피해가 쌓인다는 경고 (여전히 해결책 없음)
 * - lesson 결과 화면 원인 설명에만: 원리와 막는 법 (판이 끝난 뒤 배우는 단계)
 * 증상 모양은 plant-art.tsx 그림과 같게, 조건 숫자는 4·5절 규칙과 같게 (출처도 같음)
 */
const PEST_TEXT: Record<RiskId, { see: string; cause: string; lesson: string }> = {
  grayMold: {
    see: '꽃잎이 진 자리에 잿빛 솜털 같은 게 보여요. 요즘 잎이 마를 새가 없었죠.',
    cause: '잎이 젖은 채로 선선한 시간이 길면 퍼지는 곰팡이예요.',
    lesson: '잿빛곰팡이병은 잎이 젖은 채 15~24도가 5시간 넘게 이어지면 번져요. 습기를 빼고 밤 결로를 줄이면 막을 수 있어요. 번지기 시작하면 병 방제(약)도 도움이 되지만, 같은 약만 계속 쓰면 잘 안 들어요.',
  },
  whiteMold: {
    see: '줄기에 하얀 솜 같은 곰팡이가 붙어 있고, 그 속에 까만 알갱이가 보여요.',
    cause: '축축한 날이 하루 넘게 이어지고 밤이 서늘할 때 시든 꽃잎에서 시작해요.',
    lesson: '균핵병은 16시간 넘게 젖고 밤이 9~15도로 서늘할 때 생겨요. 공기가 고이지 않게 습기를 빼 주면 줄어요. 번지기 시작하면 병 방제(약)도 도움이 되지만, 같은 약만 계속 쓰면 잘 안 들어요.',
  },
  lateBlight: {
    see: '아래 잎에 물에 데친 듯한 검푸른 얼룩이 생겼어요. 아침마다 비닐에 물방울이 맺혀 있더라고요.',
    cause: '밤새 젖어 있는 잎을 좋아하는 병이에요. 흐린 날엔 더 빨라요.',
    lesson: '잎마름역병은 밤에 잎이 젖은 채 10~25도가 6시간 넘게 이어지면 번져요. 밤 온도를 조금만 올려도 결로가 줄어요. 병든 아랫잎을 일찍 따 주고, 번지기 시작하면 병 방제(약)도 도움이 되지만 같은 약만 계속 쓰면 잘 안 들어요.',
  },
  leafMold: {
    see: '잎 앞쪽이 연노랗게 바래고, 뒤집어 보니 갈색 곰팡이가 피어 있어요.',
    cause: '습하고 따뜻한 시간이 길면 잎 뒤에 피는 곰팡이예요.',
    lesson: '잎곰팡이병은 습도 90%가 넘는 20~25도가 하루 6시간 넘으면 생겨요. 낮에 습기를 빼 주면 줄어요. 번지기 시작하면 병 방제(약)도 도움이 되지만, 같은 약만 계속 쓰면 잘 안 들어요.',
  },
  powderyMildew: {
    see: '잎에 밀가루를 뿌린 것 같은 하얀 가루가 묻어 있어요. 요즘 온실 공기가 꽤 보송보송하네요.',
    cause: '다른 곰팡이와 달리 너무 축축하지 않을 때 퍼지는 병이에요.',
    lesson: '흰가루병은 습도 60~80%의 따뜻한 날이 이어지면 퍼져요. 환기나 보온으로 온실을 너무 말리면 오히려 늘 수 있어요. 번지기 시작하면 병 방제(약)도 도움이 되지만, 같은 약만 계속 쓰면 잘 안 들어요.',
  },
  earlyBlight: {
    see: '아래 잎에 과녁처럼 겹겹이 동그란 갈색 무늬가 생겼어요.',
    cause: '잎이 젖는 날이 쌓일수록 아래 잎부터 번지는 병이에요.',
    lesson: '겹무늬병은 잎이 젖은 시간이 며칠씩 쌓이면 번져요. 잎이 젖는 시간을 줄이면 천천히 가라앉아요. 번지기 시작하면 병 방제(약)도 도움이 되지만, 같은 약만 계속 쓰면 잘 안 들어요.',
  },
  bacterialWilt: {
    see: '한낮에 몇 포기가 축 처졌다가 저녁에 살아나요. 흙도 꽤 축축하네요.',
    cause: '더운 날 흙이 젖어 있으면 뿌리로 들어오는 세균병이에요.',
    lesson: '풋마름병은 하루 평균 25도가 넘는 더위에 흙이 젖어 있으면 생겨요. 더운 시기엔 물을 아껴 주세요.',
  },
  rootRot: {
    see: '흙이 마를 틈 없이 질척하고, 몇 포기는 줄기 밑동이 검게 변했어요.',
    cause: '흙에 물이 고이면 뿌리부터 썩게 하는 병이에요.',
    lesson: '뿌리역병은 흙에 물이 계속 고이면 생겨요. 물 주기를 쉬어 흙을 말려 주세요.',
  },
  mosaic: {
    see: '잎이 연한 초록과 짙은 초록으로 얼룩덜룩해졌어요. 요즘 줄기를 자주 만졌죠.',
    cause: '손과 가위에 묻어 포기에서 포기로 옮는 바이러스 병이에요.',
    lesson: '모자이크병은 곁순을 딸 때 손과 가위로 옮아요. 걸린 포기는 못 고치니, 작업을 줄여 더 번지지 않게 해야 해요.',
  },
  canker: {
    see: '곁순 딴 자리 주변이 갈색으로 마르고, 잎 가장자리가 타들어 가요.',
    cause: '젖은 상처로 들어오는 세균병이에요.',
    lesson: '궤양병은 이슬 맺힌 오전에 줄기에 상처가 나면 들어와요. 작업은 잎이 마른 뒤에 하는 게 좋아요.',
  },
  tylcv: {
    see: '꼭대기 새 잎이 작고 노랗게 오그라든 포기가 있어요.',
    cause: '담배가루이가 옮기는 바이러스라, 걸린 포기는 못 고쳐요.',
    lesson: '황화잎말림바이러스는 담배가루이가 옮겨요. 걸린 포기는 못 고치니, 옮기는 벌레를 줄여 더 번지지 않게 해야 해요.',
  },
  tswv: {
    see: '잎에 동그란 갈색 고리 무늬가 생긴 포기가 있어요.',
    cause: '꽃노랑총채벌레가 옮기는 바이러스라, 걸린 포기는 못 고쳐요.',
    lesson: '반점위조바이러스는 꽃노랑총채벌레가 옮겨요. 걸린 포기는 못 고치니, 옮기는 벌레를 줄여 더 번지지 않게 해야 해요.',
  },
  cmv: {
    see: '잎이 얼룩덜룩하고 좁게 오그라든 포기가 있어요.',
    cause: '진딧물이 옮기는 바이러스라, 걸린 포기는 못 고쳐요.',
    lesson: '오이모자이크바이러스는 진딧물이 옮겨요. 걸린 포기는 못 고치니, 옮기는 벌레를 줄여 더 번지지 않게 해야 해요.',
  },
  thrips: {
    see: '꽃 속에 가늘고 노란 벌레가 보이고, 열매 껍질에 하얀 긁힌 자국이 있어요.',
    cause: '반점위조바이러스까지 옮기는 벌레예요.',
    lesson: '꽃노랑총채벌레는 따뜻해지면 2주 남짓마다 한 세대씩 불어나요. 수가 적을 때 방제하는 게 가장 쉬워요.',
  },
  whitefly: {
    see: '잎을 건드리니 하얀 날벌레가 확 날아올라요. 잎이 끈적거려요.',
    cause: '황화잎말림바이러스까지 옮기는 벌레예요.',
    lesson: '담배가루이는 따뜻한 온실에서 계속 불어나요. 바이러스를 옮기기 전에 방제로 수를 줄여야 해요.',
  },
  spiderMite: {
    see: '잎에 하얀 점이 촘촘히 생기고, 잎 뒤에 아주 작은 빨간 점들이 움직여요.',
    cause: '공기가 마를수록 빨리 불어나는 벌레예요.',
    lesson: '점박이응애는 건조하고 따뜻하면 일주일 남짓마다 세대가 돌아요. 수가 적을 때 방제해야 해요.',
  },
  aphid: {
    see: '새순 뒤쪽에 작은 초록 벌레들이 모여 있어요. 지난번보다 늘었어요.',
    cause: '오이모자이크바이러스를 옮기는 벌레예요.',
    lesson: '목화진딧물은 봄·가을에 날아 들어와 금방 불어나요. 바이러스를 옮기기 전에 방제해야 해요.',
  },
};

/** 결과 화면 원인 설명에 붙일 원리 한 줄 */
export function pestLesson(id: RiskId) {
  return PEST_TEXT[id].lesson;
}

const INCURABLE_VIRUS = new Set<RiskId>(['tylcv', 'tswv', 'cmv']);

/**
 * 박 농부가 할 병해충 조언 (주의 이상인 것이 없으면 null → 화면은 날씨 조언을 씀)
 * 고르는 순서: 위험 점수가 높은 것, 단 바이러스는 손쓸 수 있는 게 없으니 다른 것이 없을 때만
 */
export function pestAdvice(state: PestState): string | null {
  const id = adviceTarget(state);
  if (!id) return null;
  const name = RISK_NAME[id];
  const isPest = (PEST_IDS as RiskId[]).includes(id);
  const t = PEST_TEXT[id];
  if (state.outbreaks.includes(id)) {
    return `${name}${subjectJosa(name)} ${isPest ? '크게 불어났어요' : '번졌어요'}! ${t.cause} 이대로면 피해가 계속 쌓여요.`;
  }
  if (state.risk[id] >= DANGER) {
    return isPest ? `${name}${subjectJosa(name)} 많아졌어요! ${t.cause}` : `${name} 같아요! ${t.cause}`;
  }
  return t.see;
}

/** 조언할 병해충: 주의 이상 중 점수가 높은 것, 바이러스는 손쓸 게 없으니 다른 것이 없을 때만 */
function adviceTarget(state: PestState): RiskId | null {
  const ids = RISK_IDS.filter((id) => state.risk[id] >= CAUTION).sort(
    (a, b) => Number(INCURABLE_VIRUS.has(a)) - Number(INCURABLE_VIRUS.has(b)) || state.risk[b] - state.risk[a],
  );
  return ids[0] ?? null;
}

/** 받침이 있으면 "이", 없으면 "가" */
function subjectJosa(word: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0 ? '이' : '가';
}

/** 박 농부 표정: 조언하는 병해충(pestAdvice와 같은 것)이 없으면 편안, 주의면 걱정, 위험이면 놀람 */
export type MentorMood = 'calm' | 'worried' | 'alarmed';
export function pestMood(state: PestState): MentorMood {
  const id = adviceTarget(state);
  if (!id) return 'calm';
  return state.risk[id] >= DANGER || state.outbreaks.includes(id) ? 'alarmed' : 'worried';
}

/** 화면 "병해 위험" 막대: 병해충 중 가장 높은 위험 점수 */
export function maxPestRisk(state: PestState) {
  return Math.max(0, ...RISK_IDS.map((id) => state.risk[id]));
}
