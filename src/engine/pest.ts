/**
 * 병해충 계산 (담당: 최준원, 시제품 — 아직 applyWeek에 연결하지 않음)
 *
 * 근거: docs/코드설명/05_병해충_로직_근거.txt (국내 자료 우선)
 *
 * 설계
 * - 30분 칸이 이어지는 시간 흐름으로 계산한다. 주를 어떻게 자르든(336칸·48칸 …) 결과가 같도록
 *   이어지는 값(젖음 연속 시간, 적산온도, 하루 집계)은 PestState에 담아 다음 호출로 넘긴다.
 * - 잎 젖음: 센서에 잎 젖음 값이 없어 상대습도 90% 이상인 칸을 젖음으로 본다.
 * - 할 일 카드는 온도·습도 값을 바꿔서 반영한다 (cards.ts의 카드 효과 값 사용).
 * - GAME 표시가 붙은 숫자는 근거 자료가 없는 게임 설정값이다.
 */
import type { CardId } from './types';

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
  /** 발생한 병해충 */
  outbreaks: RiskId[];
  /** 겹무늬병 누적 DSV */
  dsvSum: number;
  /** 균핵병: 마지막으로 밤 9~15°C였던 날로부터 지난 날 수 */
  daysSinceCoolNight: number;
  /** 풋마름병: 하루 평균 25°C 이상 연속 일수 */
  hotDayStreak: number;
  /** 뿌리역병: 물 더 주기를 연달아 쓴 횟수 */
  waterStreak: number;
  /** 해충: 이번 세대 적산온도(일도)와 지난 세대 수 */
  pestDD: Record<PestId, number>;
  generations: Record<PestId, number>;
  /** 첫 칸(0번)의 날짜 YYYY-MM-DD. 있으면 해충이 들어오는 철을 따짐, 없으면 처음부터 다 있다고 봄 */
  startDate: string | null;
  /** 해충이 온실에 들어왔는지 */
  arrived: Record<PestId, boolean>;
};

/** 한 번 호출(칸 묶음)에서 생긴 일 — 박 농부 말·원인 설명에 씀 */
export type PestReport = {
  infections: Partial<Record<DiseaseId, number>>;
  newGenerations: Partial<Record<PestId, number>>;
  newOutbreaks: RiskId[];
  wetHours: number;
  /** 위험 단계 (유형별은 그 유형에서 가장 높은 것) */
  levels: Record<RiskId, RiskLevel>;
  typeLevels: Record<RiskType, RiskLevel>;
  /** 위험 점수가 높은 순 상위 항목 (화면에는 1~2개만) */
  top: { id: RiskId; risk: number; level: RiskLevel }[];
};

export type PestOptions = {
  /** 이 묶음에서 쓴 할 일 카드 */
  cards?: CardId[];
  /** 꽃이 피는 시기 이후인지 (균핵병은 시든 꽃이 감염 자리) */
  flowering?: boolean;
  /** 습도 처리 (기본: 원래 값 그대로) */
  humidityMode?: HumidityMode;
};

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
const SLOTS_PER_DAY = 48;

/** 위험 단계 경계 (GAME) */
const CAUTION = 40;
const DANGER = 70;
/** "위험"인 날이 이만큼 쌓이면 발생 (渡辺 외 2021: 세 번째 위험 판정 뒤 발생 — 구조만 빌림) */
const OUTBREAK_DANGER_DAYS = 3;
/** 시작 뒤 이 날 수가 지나야 발생 판정 (GAME) — 감염은 쌓이지만 첫 주엔 경고만 보고 대응할 기회를 줌 */
const OUTBREAK_FROM_DAY = 7;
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
const NO_DECAY = new Set<RiskId>([
  'earlyBlight',
  'thrips',
  'whitefly',
  'spiderMite',
  'aphid',
  'tylcv',
  'tswv',
  'cmv',
  'mosaic',
]);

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

function isNight(h: number) {
  return h >= 18 || h < 6;
}

function isDaytime(h: number) {
  return h >= 6 && h < 18;
}

/**
 * 할 일 카드를 온도·습도에 반영 (값은 cards.ts 카드 효과와 같게)
 * - 환기: 낮(06~18시) 온도 −3°C, 습도 −8%p
 * - 차광: 낮 온도 −2°C (수증기량은 그대로라 습도는 올라감)
 * - 보온 커튼: 밤 온도 +2°C (같은 수증기량에서 습도가 내려가 결로가 줄어듦)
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
    if (cards.includes('curtain') && isNight(hour)) {
      h = rhAfterTemp(h, t, t + 2);
      t += 2;
    }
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
  };
}

function zeroRecord<K extends string>(keys: readonly K[]) {
  return Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;
}

// ───────────────────────── 시작 상태 ─────────────────────────

/** startDate: 첫 칸의 날짜(YYYY-MM-DD). 주면 해충이 들어오는 철을 따짐 */
export function createPestState(startDate: string | null = null): PestState {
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
    pestDD: zeroRecord(PEST_IDS),
    generations: zeroRecord(PEST_IDS),
    startDate,
    arrived: Object.fromEntries(PEST_IDS.map((p) => [p, startDate == null])) as Record<PestId, boolean>,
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
  let wetSlotsTotal = 0;

  const addRisk = (id: RiskId, pts: number) => {
    s.risk[id] = Math.max(0, Math.min(100, s.risk[id] + pts));
  };
  const infect = (id: DiseaseId, times = 1) => {
    infections[id] = (infections[id] ?? 0) + times;
    addRisk(id, (INFECTION_POINTS[id] ?? 0) * times);
  };

  // ── 행동 규칙: 묶음마다 한 번 ──
  if (cards.includes('prune')) {
    // 농사로: TMV는 눈따기 등 작업 때 접촉 전염 (점수는 GAME)
    infect('mosaic');
  }
  s.waterStreak = cards.includes('water') ? s.waterStreak + 1 : 0;
  if (s.waterStreak >= 2) {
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

  const climate = applyCardsToClimate(temp, cleanHumidity(humidity, options.humidityMode), s.slot, cards);

  for (let i = 0; i < climate.temp.length; i++) {
    const t = climate.temp[i];
    const h = climate.humidity[i];
    const hour = hourOf(s.slot);
    if (s.startDate && s.slot % SLOTS_PER_DAY === 0) {
      const m = monthAt(s.startDate, s.slot);
      for (const p of PEST_IDS) if (!s.arrived[p] && PEST_ARRIVAL_MONTHS[p].includes(m)) s.arrived[p] = true;
    }

    if (t == null || h == null) {
      // 센서가 빈 칸: 연속 시간을 끊는다
      s.runs = { gray: 0, white: 0, blight: 0 };
    } else {
      const wet = h >= WET_RH;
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
        if (s.runs.white >= 32 && s.daysSinceCoolNight <= 7 && options.flowering) {
          infect('whiteMold');
          s.runs.white = 0;
        }
      } else s.runs.white = 0;

      // 잎마름역병: 밤에 젖음 + 10~20°C가 4시간(8칸) 이상 (농사로 기술자료 대발생 조건 ①②)
      if (isNight(hour) && wet && t >= 10 && t <= 20) {
        s.runs.blight++;
        if (s.runs.blight >= 8) {
          infect('lateBlight');
          s.runs.blight = 0;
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
    if (s.slot % SLOTS_PER_DAY === 0) endOfDay(s, cards, infect);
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
      wetHours: wetSlotsTotal / 2,
      levels,
      typeLevels,
      top,
    },
  };
}

/** 자정 정산: 하루 단위 병(겹무늬·잎곰팡이·흰가루·풋마름·궤양), 점수 감소, 발생 판정 */
function endOfDay(s: PestState, cards: CardId[], infect: (id: DiseaseId, times?: number) => void) {
  const d = s.day;
  const todayInfected = new Set<RiskId>();
  const mark = (id: DiseaseId) => {
    infect(id);
    todayInfected.add(id);
  };

  if (d.slots > 0) {
    const mean = d.tempSum / d.slots;

    // 겹무늬병: DSV 누적 35에서 위험 (TOM-CAST, UConn IPM). 마른 날은 조금씩 줄고 상한까지만 쌓임 (GAME)
    const wetHours = d.wetSlots / 2;
    const dsv = wetHours > 0 ? dailyDSV(wetHours, d.wetTempSum / d.wetSlots) : 0;
    s.dsvSum = dsv > 0 ? Math.min(DSV_CAP, s.dsvSum + dsv) : Math.max(0, s.dsvSum - DSV_DRY_DECAY);
    s.risk.earlyBlight = Math.min(100, (s.dsvSum / DSV_DANGER) * DANGER);
    if (dsv > 0) todayInfected.add('earlyBlight');

    // 잎곰팡이병·흰가루병: 좋은 조건이 하루 6시간(12칸) 이상이면 감염 1회 (시간 기준은 GAME)
    if (d.leafMoldSlots >= 12) mark('leafMold');
    if (d.powderySlots >= 12) mark('powderyMildew');

    // 균핵병 자낭반 조건: 밤 최저 9~15°C
    s.daysSinceCoolNight = d.nightMin >= 9 && d.nightMin <= 15 ? 0 : s.daysSinceCoolNight + 1;

    // 풋마름병: 하루 평균 25°C 이상이 3일 이어지고 물을 더 준 주 (경상국립대 적온 25~30°C, 흙 수분 많을 때)
    s.hotDayStreak = mean >= 25 ? s.hotDayStreak + 1 : 0;
    if (s.hotDayStreak >= 3 && cards.includes('water')) mark('bacterialWilt');

    // 궤양병: 이슬 있는 오전(2시간 이상 젖음)에 곁순 따기, 하루 평균 20~30°C (경상국립대 적온 25~27°C, 한여름 진전 없음)
    if (cards.includes('prune') && d.morningWet >= 4 && mean >= 20 && mean <= 30) mark('canker');
  }

  for (const id of RISK_IDS) {
    // 줄어들지 않는 것: 겹무늬병(DSV 누적), 해충(방제 수단 없이는 밀도가 안 줄어듦), 바이러스·작업 전염(한번 걸리면 남음)
    if (NO_DECAY.has(id)) continue;
    if (!todayInfected.has(id)) s.risk[id] = Math.max(0, s.risk[id] - DAILY_DECAY);
  }
  const canOutbreak = s.slot >= OUTBREAK_FROM_DAY * SLOTS_PER_DAY;
  for (const id of RISK_IDS) {
    if (canOutbreak && s.risk[id] >= DANGER) {
      s.dangerDays[id]++;
      if (s.dangerDays[id] >= OUTBREAK_DANGER_DAYS && !s.outbreaks.includes(id)) s.outbreaks.push(id);
    }
  }
  s.day = emptyDay();
}

// ───────────────────────── 수확·상품성 피해 ─────────────────────────

/**
 * 병해충별 피해 크기 (담당: 최준원 — 값은 여기 표 하나만 고치면 됨)
 *
 * 국내 자료에 수확 감소율 숫자가 있는 건 TYLCV뿐이라(복합감염률 10%↑마다 405.4kg/10a 감소, 경기 광주 시설토마토),
 * 나머지는 국내 자료의 피해 양상으로 등급만 나누고 크기는 게임 설정값(GAME)으로 둔다.
 * - heavy : 포기 전체가 죽거나 치료가 안 됨 — 잎마름역병(역병 계열 "1~2주 만에 전 포장 황폐화"), 풋마름병·뿌리역병(포기 시듦),
 *           바이러스 3종(농진청: 치료제 없음, 수확량·상품성 감소)
 * - medium: 열매·줄기를 상하게 함 — 잿빛곰팡이병(과실 무름, 농사로), 균핵병(줄기·과실 무름), 궤양병, 모자이크병, 점박이응애(잎 갈변·생육 억제)
 * - light : 주로 잎만 — 잎곰팡이병(잎에만 증상, 농사로), 흰가루병, 겹무늬병, 총채벌레·가루이·진딧물 직접 피해(본 피해는 바이러스 매개)
 * fruit: 열매에 직접 상처·무늬가 생겨 상품 비율도 깎는지
 */
export const PEST_DAMAGE: Record<RiskId, { tier: DamageTier; fruit: boolean }> = {
  lateBlight: { tier: 'heavy', fruit: true },
  bacterialWilt: { tier: 'heavy', fruit: false },
  rootRot: { tier: 'heavy', fruit: false },
  tylcv: { tier: 'heavy', fruit: true },
  tswv: { tier: 'heavy', fruit: true },
  cmv: { tier: 'heavy', fruit: true },
  grayMold: { tier: 'medium', fruit: true },
  whiteMold: { tier: 'medium', fruit: true },
  canker: { tier: 'medium', fruit: true },
  mosaic: { tier: 'medium', fruit: true },
  spiderMite: { tier: 'medium', fruit: false },
  leafMold: { tier: 'light', fruit: false },
  powderyMildew: { tier: 'light', fruit: false },
  earlyBlight: { tier: 'light', fruit: true },
  thrips: { tier: 'light', fruit: true },
  whitefly: { tier: 'light', fruit: true },
  aphid: { tier: 'light', fruit: false },
};

export type DamageTier = 'heavy' | 'medium' | 'light';

/** "위험" 단계로 한 주를 보내면 줄어드는 수확(%). "주의"는 이것의 1/4 (GAME) */
export const DAMAGE_PER_WEEK: Record<DamageTier, number> = { heavy: 3, medium: 2, light: 1 };
const CAUTION_SHARE = 0.25;
/** 한 주에 병해충으로 줄어드는 수확 상한(%) — 여러 개가 겹쳐도 (GAME) */
const WEEKLY_DAMAGE_CAP = 6;

export type PestDamage = {
  /** 이번 주 줄어든 수확 % */
  harvestLoss: number;
  /** 이번 주 줄어든 상품 비율 %p */
  qualityLoss: number;
  /** 피해가 가장 큰 병해충 */
  worst?: RiskId;
  /** 이번 주 새로 발생한 병해충 */
  outbreaks: RiskId[];
};

/** 한 주 진행 뒤 위험 단계로 그 주 피해를 계산 */
export function weeklyPestDamage(report: PestReport): PestDamage {
  let harvest = 0;
  let quality = 0;
  let worst: RiskId | undefined;
  let worstLoss = 0;
  for (const id of RISK_IDS) {
    const level = report.levels[id];
    if (level === 'safe') continue;
    const loss = DAMAGE_PER_WEEK[PEST_DAMAGE[id].tier] * (level === 'danger' ? 1 : CAUTION_SHARE);
    harvest += loss;
    if (PEST_DAMAGE[id].fruit) quality += loss;
    if (loss > worstLoss) {
      worstLoss = loss;
      worst = id;
    }
  }
  return {
    harvestLoss: Math.min(WEEKLY_DAMAGE_CAP, harvest),
    qualityLoss: Math.min(WEEKLY_DAMAGE_CAP, quality),
    worst,
    outbreaks: report.newOutbreaks,
  };
}

/** 화면용: 위험 점수가 "주의" 이상인 병해충, 높은 순 */
export function riskyPests(state: PestState, limit = 2) {
  return RISK_IDS.filter((id) => state.risk[id] >= CAUTION)
    .sort((a, b) => state.risk[b] - state.risk[a])
    .slice(0, limit)
    .map((id) => ({ id, name: RISK_NAME[id], level: levelOf(state.risk[id]) }));
}

/** 화면 "병해 위험" 막대: 병해충 중 가장 높은 위험 점수 */
export function maxPestRisk(state: PestState) {
  return Math.max(0, ...RISK_IDS.map((id) => state.risk[id]));
}
