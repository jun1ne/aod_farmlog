/**
 * 생육 로직 (담당: 박서우)
 *
 * 기준: 팀 문서 「팜로그 토마토 작형(작기) 기준 및 근거」 2·7장, 기획서 v0.6 6.1·6.2
 *
 * 두 부분으로 나뉩니다.
 * 1) 작기 달력 computeCalendar — 실측 온도(실제 농부가 관리한 온실)로 화방 개화·적심·수확 날짜를 계산.
 *    판 시작 때 한 번 정해지고 플레이어 선택으로 바뀌지 않음 (12/2 결정: 날짜는 실측 고정)
 * 2) 주마다 생육 growWeek — 그 주에 고른 카드(와 위기 선택)를 실측 환경에 더한 온도·습도·광량(adjustEnvironment)과
 *    물 주기·곁순 따기로 화방별 착과율·기형과·열과·빛 부족, 작물 수분·곁순·활력을 바꿈 → growthResult로 수확량 계산
 */
import { adjustEnvironment } from './actions';
import { DAY_START_HOUR, NIGHT_START_HOUR } from './day-night';
import type {
  CardId,
  CropCalendar,
  EventChoice,
  CropSeason,
  GameSettings,
  GrowthResult,
  GrowthState,
  GrowthWeekReport,
  TrussCalendar,
  WeekData,
} from './types';

const SLOTS_PER_DAY = 48;
const HOURS_PER_SLOT = 0.5;

/* ─────────────── 근거가 있는 기준 (작형 기준 문서) ─────────────── */

/** 작형별 정식일과 작기 강제 종료 상한 (MM-DD). 2장 표, 한국농촌경제연구원(2004) 표 2-2 */
export const SEASON_DATES: Record<CropSeason, { plant: string; cap: string }> = {
  spring: { plant: '03-16', cap: '07-31' },
  autumn: { plant: '09-09', cap: '12-31' },
};

/**
 * 4화방에서 적심 (팀 설계, 12/7). 이전 5화방은 참고 자료의 중간값이었음.
 * 국내 농가 화방 속도(trussRate)로 계산했을 때 2025년 수확 종료가 농업기술길잡이 작기
 * (반촉성 6/15~20, 억제 12/18~20)와 가장 가깝고 작기 상한(7/31, 12/31)에 걸리지 않는 화방 수.
 * 5화방이면 억제 5화방이 12/31까지 못 익음
 */
export const TRUSS_COUNT = 4;

/**
 * 자동 적심(GameSettings.autoTopping, 12-15): 온도대로 계속 피는 화방 중 "작기 끝 TOPPING_MARGIN_DAYS일 전까지 다 익는 화방"까지 키움.
 * 농진청 대표 농가 5개 작기의 실제 화방 기록(2.생육 "화방번호")과 비교: 계산 7·10·29·28·20 vs 실제 6·9·26·33·19화방
 * (광주 하반기·상반기·사천·김제·철원, 평균 차이 2.2화방). 여유 일수는 게임 설정값 — 0~21일 모두 평균 차이 2.0~2.8로 비슷해
 * 마지막 주 안에 수확이 끝나도록 7일로 둠
 */
export const TOPPING_MARGIN_DAYS = 7;

/** 이 작기에서 키우는 화방 수 (예전 저장본엔 trussCount가 없어 4) */
export const trussCountOf = (calendar: CropCalendar) => calendar.trussCount ?? TRUSS_COUNT;

/**
 * 실제 농가가 포기당 화방 하나에서 거둔(출하한) 양 kg — 창업 시뮬레이터 수확량의 기준 (12-17, 근거 등급 A)
 * 수확량(kg) = 화방 수 × 포기 수 × FARM_KG_PER_TRUSS × 수확률. 작기가 길어 화방이 많을수록 많이 거둠
 * 근거: 농촌진흥청 스마트팜 현장 농가 데이터(완숙토마토 2022~2023) 출하 기록 ÷ (식부면적 × 재식밀도) ÷ 생육 조사 마지막 화방 번호.
 * 출하 20줄↑·4개월↑, 밀도 5~12주/평, 평당 150kg↓, 화방 20개↑(조사가 끝까지 된 작기)인 15작기의 중간값 0.268
 * (25~75% 0.166~0.37, 평당 출하 중간 62kg). 대표 농가: 사천 2023 31번 0.34, 김제 2023 18번 0.378.
 * 분석: scripts/validate/kg-per-truss-check.py (fruitsPerTruss × fruitWeightG는 게임 설정값이라 kg 계산에 쓰지 않음)
 */
export const FARM_KG_PER_TRUSS_MEASURED = 0.268;
/**
 * 실제 농부처럼 관리했을 때 게임 최종 수확률 (12-23) — 기본 설정 + 병해충이 발생하면 묻는 대로 방제, 5개 작기(광주 2·사천·김제·철원)
 * 연동 판의 평균 78%(70·82·83·80·77). 농가 출하(0.268kg)엔 실제 손실이 이미 들어 있으므로 이 값으로 나눠 "피해 없을 때" 기준을 만듦 (D)
 */
export const FARMER_PLAY_HARVEST = 0.78;
/** 수확률 100%(피해 없음)일 때 포기당 화방 하나 수량 kg = 0.268 ÷ 0.78 ≈ 0.344. 농부처럼 관리하면 수확률 ≈ 78% → 실제 중간 농가 수량 */
export const FARM_KG_PER_TRUSS = FARM_KG_PER_TRUSS_MEASURED / FARMER_PLAY_HARVEST;

/**
 * 하루 화방 출현 속도 (화방/일) = 0.1105 + 0.0067 × (일평균 기온 − 20). 20°C 초과는 20°C로 계산
 * 농촌진흥청 스마트팜 현장 농가 데이터(완숙토마토 2022~2024, 93개 작기)의 4주 구간 406개에서
 * 온실 안 일평균 기온과 화방 수 증가를 맞춘 식. 2022~2023년으로 만든 식이 2024년을 맞히는 오차가
 * Heuvelink(1994) 식(0.146 + 0.010 × (기온 − 20))의 절반. 실제 농가는 20°C 이상에서 더 빨라지지 않고 약 9일에 1개.
 * 7°C 이하는 0 (Shamshiri 등 2018). 농가 데이터에 14°C 아래가 거의 없어 이 부분은 문헌 규칙을 씀
 */
export function trussRate(dailyMean: number) {
  if (dailyMean <= 7) return 0;
  return 0.1105 + 0.0067 * (Math.min(dailyMean, 20) - 20);
}

/** 개화 → 성숙 일수. Adams 등(2001), 농업기술길잡이 37쪽과 일치. 7°C는 진행 없음(팀 규칙) */
const RIPEN_POINTS: [temp: number, ratePerDay: number][] = [
  [7, 0],
  [14, 1 / 95],
  [18, 1 / 65],
  [22, 1 / 46],
  [26, 1 / 42],
];

/** 하루 과실 성숙 진행도 (0~1, 합이 1이면 수확). 표 사이는 직선 보간, 26°C 초과는 26°C 값 */
export function ripenRate(dailyMean: number) {
  if (dailyMean <= RIPEN_POINTS[0][0]) return 0;
  const last = RIPEN_POINTS[RIPEN_POINTS.length - 1];
  if (dailyMean >= last[0]) return last[1];
  for (let i = 1; i < RIPEN_POINTS.length; i++) {
    const [t1, r1] = RIPEN_POINTS[i];
    if (dailyMean <= t1) {
      const [t0, r0] = RIPEN_POINTS[i - 1];
      return r0 + ((r1 - r0) * (dailyMean - t0)) / (t1 - t0);
    }
  }
  return last[1];
}

/* ─────────────── 게임 설정값 (근거 자료 없음, 밸런스 조정 때 바꿈) ─────────────── */

/**
 * 판정 기준 온도·습도는 기획서 6.1·6.2(제주 농업기술원, 농업기술길잡이 74쪽),
 * 효과의 크기(…_PER_HOUR 등)는 게임 설정값입니다 (기획서 10장 "규칙" 위험 요소).
 */
export const GROWTH_RULES = {
  /** 낮 시간 (시) — 이 시간대는 "낮" 기준, 나머지는 "밤" 기준으로 판정. 12-22: 7~19시 → 6~18시 (모든 판정 공통, day-night.ts) */
  dayStartHour: DAY_START_HOUR,
  dayEndHour: NIGHT_START_HOUR,

  /**
   * 피해가 없을 때 화방 하나에 남기는 열매 수. 12-23 5 → 4: 농진청 현장 농가 데이터에서 농가가 화방당 3~4개로 솎음(heat-set-check.py 기록, A).
   * 수확률은 무게 비율이라 결과엔 닿지 않고, 화면의 열매 개수·"잃은 열매 n개"에만 쓰임
   */
  fruitsPerTruss: 4,
  /** 피해가 없을 때 착과율 */
  baseSetRate: 0.95,
  /** 착과율 최저값 (아무리 나빠도 이만큼은 맺힘) */
  minSetRate: 0.2,
  /**
   * 열매 하나 무게(g), 활력 100일 때. 활력 0이면 minFruitWeightRatio배.
   * 수확률은 무게 비율이라 fruitWeightG·fruitsPerTruss는 나눗셈에서 지워짐 → 바꿔도 수확률·등급은 같고 kg만 바뀜.
   * 결과를 정하는 값은 minFruitWeightRatio (활력이 열매 크기에만 영향, 개수에는 영향 없음 — 설명서 6.1·12.1)
   */
  fruitWeightG: 200,
  minFruitWeightRatio: 0.5,
  /**
   * 열매 크기의 온도 몫 (12-23, 박서우 인수인계 2번 안): 그 화방이 크는 동안(꽃 핀 다음 날 ~ 수확일) 하루 평균 온도의 평균이
   * fruitHeatOkC 이하면 1, fruitHeatHalfC면 0.5, 그 사이 직선, 그 위는 0.5.
   * 열매 크기 = fruitWeightG × 온도 몫 × 활력 몫. 더위는 "그 화방에만" 남고 몇 달 뒤 화방까지 작게 만들지 않음.
   * 방향: 30℃ 이상이면 호흡 소모가 커져 열매 비대가 나빠짐(제주 농업기술원 토마토, B). 25℃·크기는 게임 설정값(D).
   * 예전엔 고온 시간이 활력을 깎아(−0.2/시간) 한여름 더위가 그 뒤 모든 화방을 작게 만들었는데, 실제 농가 15작기에서는
   * 더운 작기일수록 열매가 작다는 흔적이 없었음(scripts/validate/vitality-size-check.py)
   */
  fruitHeatOkC: 25,
  fruitHeatHalfC: 33,

  /** 개화 후 며칠 동안 착과 판정을 하나 (꽃가루·수정 시기) */
  setWindowDays: 7,
  /**
   * 고온 착과 피해 (12-15 바꿈): 착과 판정 기간(setWindowDays) 하루 평균 온도의 평균으로 정함.
   * 평균 heatSetMeanOk℃ 이하면 피해 없음, heatSetMeanSevere℃면 열매 수가 heatSetMaxCut만큼 줄고, 그 사이는 직선.
   * 근거: Peet·Sato·Gardner(1998, Plant Cell Environ. 21:225–231) — 하루 평균 25℃(낮 28/밤 22) 대비 29℃(32/26)에서
   * 열매 수 10%. Peet·Willits·Gardner(1997, J. Exp. Bot. 48)도 하루 평균 온도가 착과를 정한다고 봄.
   * 한계: 온도가 일정한 생육상에서 개화부터 익을 때까지 계속 더운 조건이라, 낮밤이 오가는 실제 온실보다 세게 나올 수 있음.
   * 예전 규칙(낮 30℃↑ 1시간마다 −0.8%p, 35℃↑ 추가 −0.8%p, 밤 20℃↑ −0.2%p — 크기는 게임 설정값)은 화방이 모두
   * 한여름에 피는 작기(광주 하반기)에서 실제 농가 착과 기록보다 훨씬 크게 나와 바꿈. 밤 온도는 하루 평균에 들어감
   *
   * 12-17 실제 온실에 맞춤: 피해 시작 25 → 29℃, 최대 피해 29 → 33℃ (기울기 "4℃에 90%"는 Peet 그대로).
   * 근거: 농촌진흥청 스마트팜 현장 농가 데이터(완숙토마토 2022~2024) 99작기 화방 1,375개(센서 오류 작기 뺌) — 화방별 착과율(착과수 ÷ 꽃수,
   * 개체별 최댓값의 중간값)과 첫 개화 조사일 − 3일부터 7일 하루 평균 온실 온도를 짝지음. 작기마다 18~24℃ 화방 착과율로
   * 나눈 값의 중간이 24~29℃ 구간 모두 1.00(28~29℃ 화방 19개·12작기), 25% 지점도 0.8~1.0 → 29℃까지 줄어든 흔적 없음.
   * 30℃ 넘는 실측은 거의 없어(완주 2022 16번 농가 겨울 34~38℃는 센서 오류로 뺌) 29℃ 위 기울기는 Peet 값을 빌림.
   * 한계: 농가가 열매를 솎아(화방당 3~4개) 가벼운 착과 감소는 착과수에 안 드러남. 철원 2023 9번 12화방(28.3℃ 0.33)처럼
   * 29℃ 아래에서 줄어든 화방도 있음. 분석 스크립트: scripts/validate/heat-set-check.py
   */
  heatSetMeanOk: 29,
  heatSetMeanSevere: 33,
  heatSetMaxCut: 0.9,
  /** 개화 무렵 10°C 이하 1시간마다 늘어나는 기형과 비율 (6.2 "10°C 이하 → 기형과 +") */
  coldMalformPerHour: 0.004,
  /** 5°C 이하이면 1시간마다 추가로 늘어나는 기형과 비율 */
  frostMalformPerHour: 0.008,
  maxMalformed: 0.5,

  /**
   * 열과 (12-15 바꿈). 익을 무렵(수확 crackWindowDays일 전부터) "열과 날"마다 crackPerDay씩 쌓임.
   * 열과 날 = 하루 온도차(낮 최고 − 밤 최저)가 crackSwingC 이상이고 낮 습도 70% 이상이 crackHumidHours시간 이상인 날.
   * 근거: 열과는 열매 속이 껍질보다 빨리 불어날 때 생기며, 낮 고온·고습과 밤 저온(큰 온도차), 마른 뒤 갑자기 물을 많이 줄 때
   * 잘 생김(제주 농업기술원 "낮 습도 70% 이상이면 열과 우려", 국립원예특작과학원 농사로 영상, McAvoy·Penn State·UMass 자료).
   * 예전 규칙(낮 습도 70% 이상 시간마다)은 문을 닫아 늘 습한 겨울 온실에서 1년 내내 최대치가 돼(사천 농가 12~2월 낮 98~100%) 바꿈.
   * 15℃·4시간·3%·10%는 게임 설정값 — 15℃는 농가·파주 기록에서 하루 온도차 상위 10% 정도
   */
  crackWindowDays: 14,
  crackSwingC: 15,
  crackHumidHours: 4,
  crackPerDay: 0.03,
  /** 마른 상태(수분 dryBelow 미만)에서 물을 주면 익을 무렵 화방에 한 번에 생기는 열과 */
  crackOnSurge: 0.1,
  maxCracked: 0.3,

  /**
   * 하루 광량 합(DLI, mol/m²/일)이 이보다 작으면 빛 부족한 날 (6.2 "광량 부족 → 당도·착색 −").
   * 광량 단위는 μmol/m²/s(파주 데이터 schema.json). DLI = Σ(광량 × 1800초) ÷ 1,000,000
   * 파주 센서의 2025년 작기 DLI 중앙값이 1.7~4.4라 문헌 기준(토마토 10 이상)을 그대로 쓰면 거의 매일 부족이 됨.
   * 그래서 이 온실에서도 유난히 어두운 날만 잡도록 정한 게임 설정값
   */
  lowLightDli: 1,
  /**
   * 12-23: 빛 부족한 날 = 병해충 "흐린 날"과 같은 정의 — 그날 광량 합이 최근 28일(7일 이상 쌓인 뒤) 상위 10% 날의 절반 미만.
   * 농가 데이터(바깥 일사 × 피복 투과 0.7)의 하루 광량 월 중앙값이 10~43mol이라 고정 기준 1mol은 거의 안 걸렸고,
   * 토마토 최소 광량의 국내 기준은 못 찾음 → 그 온실·그 계절에서 유난히 어두운 날로 (흐린 날 정의: pest.ts, 농사로 역병 자료, D)
   * lowLightDli는 광량 기록이 7일 안 쌓였을 때만 씀
   */
  lowLightRefDays: 28,
  lowLightRefMinDays: 7,
  lowLightRefQuantile: 0.9,
  lowLightRatio: 0.5,
  /** 빛 부족한 날 하루마다 줄어드는 상품 비율 */
  lowLightPremiumLossPerDay: 0.01,
  maxLowLightPremiumLoss: 0.5,

  /** 활력: 시작값과 시간당 변화 */
  startVitality: 80,
  goodHourVitality: 0.04,
  /** 12-23: 고온은 활력에서 뺌(→ 열매 크기의 온도 몫으로). 활력에는 저온·물 부족·곁순만 남김. 예전 값 −0.2·−0.2 */
  hotHourVitality: 0,
  extremeHotHourVitality: 0,
  coldHourVitality: -0.15,

  /**
   * 물 주기 (기획서 6.3 "물 주기 → 수분·열과 위험 조정", 크기는 게임 설정값)
   * 수분은 하루마다 마르고(더운 날 더 빨리), 물을 주면 오른다.
   * 너무 마르면 활력이 떨어지고(시듦), 너무 많으면 익을 무렵 열과가 두 배로 생긴다.
   */
  startWater: 60,
  waterAdd: 30,
  dailyDry: 2,
  dryPerHotHour: 0.3,
  dryBelow: 30,
  dryVitalityPerDay: -1,
  wetAbove: 85,
  wetCrackMultiplier: 2,

  /**
   * 곁순 따기 (기획서 6.3 "곁순 따기 → 활력 조정", 크기는 게임 설정값)
   * 곁순은 매주 자란다. 1주까지는 괜찮지만 그보다 오래 두면 영양이 곁순으로 가서 하루마다 활력이 떨어진다.
   */
  suckerFreeWeeks: 1,
  /** 이 주 수를 넘으면 더 나빠지지 않음 */
  suckerMaxWeeks: 4,
  suckerVitalityPerDayPerWeek: -0.3,
};

/* ─────────────── 날짜 도우미 ─────────────── */

function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** 작형의 정식일 YYYY-MM-DD */
export function plantDateOf(settings: GameSettings) {
  return `${settings.year}-${SEASON_DATES[settings.season].plant}`;
}

/**
 * 정식일부터 하루씩 일평균 온도. 주 데이터(30분 간격)를 이어 붙여 48칸씩 평균.
 * 하루가 통째로 비면 전날 값을 씀 (2025년 작기 구간은 결측일 없음)
 */
export function dailyMeans(weeks: WeekData[]) {
  const slots = weeks.flatMap((w) => w.temp);
  const means: number[] = [];
  for (let i = 0; i + SLOTS_PER_DAY <= slots.length; i += SLOTS_PER_DAY) {
    const values = slots.slice(i, i + SLOTS_PER_DAY).filter((v): v is number => v !== null);
    if (values.length) means.push(values.reduce((s, v) => s + v, 0) / values.length);
    else if (means.length) means.push(means[means.length - 1]);
    else means.push(NaN);
  }
  // 첫날이 비어 있었으면 처음 나오는 값으로 채움
  const first = means.find((m) => !Number.isNaN(m)) ?? 0;
  return means.map((m) => (Number.isNaN(m) ? first : m));
}

/* ─────────────── 1) 작기 달력 ─────────────── */

/**
 * 실측 온도로 화방 개화·적심·수확 날짜를 계산 (작형 기준 문서 7장 규칙).
 * - 정식일 = 1화방 개화일
 * - 정식 다음 날부터 매일 화방 속도를 더해 1이 될 때마다 다음 화방 개화, 마지막(4)화방이 피면 적심
 * - 각 화방은 개화 다음 날부터 매일 성숙 진행도를 더해 1이 되면 수확
 * - 마지막 화방이 익으면 수확 종료. 작기 상한(반촉성 7/31, 억제 12/31)을 넘지 않음
 *
 * weeks는 정식일(첫 주 startDate)부터 이어진 실측 주 데이터. 날짜 계산에는 내 선택을 더하지 않은 실측 온도만 씀.
 * 2025년 결과는 작형 기준 문서 2장 표와 같음 (scripts/check-growth.mts로 확인)
 */
export function computeCalendar(weeks: WeekData[], settings: GameSettings): CropCalendar {
  const plantDate = weeks[0]?.startDate ?? plantDateOf(settings);
  const capDay = daysBetween(plantDate, settings.capDate ?? `${settings.year}-${SEASON_DATES[settings.season].cap}`);
  const means = dailyMeans(weeks);
  const lastDay = Math.min(capDay, means.length - 1);

  // 자동 적심이면 작기 끝까지 계속 피워 본 뒤, 제때 익는 화방까지만 남김
  const auto = settings.autoTopping === true;
  const maxTrusses = auto ? Infinity : TRUSS_COUNT;
  const flowerDays = [0];
  const harvestDays: (number | null)[] = [null];
  const ripeness = [0];
  let trussProgress = 0;

  for (let day = 0; day <= lastDay; day++) {
    const t = means[day];
    for (let i = 0; i < flowerDays.length; i++) {
      if (harvestDays[i] === null && day > flowerDays[i]) {
        ripeness[i] += ripenRate(t);
        if (ripeness[i] >= 1) harvestDays[i] = day;
      }
    }
    if (flowerDays.length < maxTrusses && day > 0) {
      trussProgress += trussRate(t);
      if (trussProgress >= 1) {
        trussProgress -= 1;
        flowerDays.push(day);
        harvestDays.push(null);
        ripeness.push(0);
      }
    }
    if (!auto && flowerDays.length === TRUSS_COUNT && harvestDays[TRUSS_COUNT - 1] !== null) break;
  }

  let trussCount = TRUSS_COUNT;
  if (auto) {
    // 화방은 앞에서부터 차례로 익으므로, 제때 익는 화방은 앞쪽 몇 개. 하나도 없으면(아주 짧은 작기) 1화방만
    const due = lastDay - TOPPING_MARGIN_DAYS;
    let keep = 0;
    while (keep < flowerDays.length && harvestDays[keep] !== null && (harvestDays[keep] as number) <= due) keep++;
    trussCount = Math.max(1, keep);
    flowerDays.length = trussCount;
    harvestDays.length = trussCount;
  }

  const trusses: TrussCalendar[] = flowerDays.map((flowerDay, i) => {
    const harvestDay = harvestDays[i];
    return {
      no: i + 1,
      flowerDay,
      flowerDate: addDays(plantDate, flowerDay),
      harvestDay,
      harvestDate: harvestDay === null ? null : addDays(plantDate, harvestDay),
    };
  });

  const lastTruss = trusses.length === trussCount ? trusses[trussCount - 1] : undefined;
  const endedByCap = lastTruss?.harvestDay == null;
  const endDay = endedByCap ? lastDay : (lastTruss!.harvestDay as number);

  return {
    plantDate,
    trusses,
    trussCount,
    toppingDate: lastTruss?.flowerDate ?? null,
    firstHarvestDate: trusses[0].harvestDate,
    harvestEndDate: addDays(plantDate, endDay),
    totalWeeks: Math.floor(endDay / 7) + 1,
    endedByCap,
  };
}

/** 그 주의 생육 단계 이름 (플레이 화면 표시용) */
export function growthStageOfWeek(calendar: CropCalendar, week: number) {
  const lastDayOfWeek = week * 7 - 1;
  const firstDayOfWeek = lastDayOfWeek - 6;
  const topping = calendar.trusses[trussCountOf(calendar) - 1]?.flowerDay ?? Infinity;
  const firstHarvest = calendar.trusses[0].harvestDay ?? Infinity;
  if (week === 1) return '정식·뿌리 내리기';
  if (lastDayOfWeek >= firstHarvest) return '수확기';
  if (firstDayOfWeek > topping) return '열매 키우기';
  return '개화·착과기';
}

/* ─────────────── 2) 주마다 생육 ─────────────── */

/** 새 판의 생육 상태 */
export function createGrowth(weeks: WeekData[], settings: GameSettings): GrowthState {
  const calendar = computeCalendar(weeks, settings);
  return {
    calendar,
    vitality: GROWTH_RULES.startVitality,
    water: GROWTH_RULES.startWater,
    suckerWeeks: 0,
    trusses: calendar.trusses.map((t) => ({
      ...t,
      setRate: GROWTH_RULES.baseSetRate,
      heatLoss: 0,
      warmNightLoss: 0,
      malformed: 0,
      cracked: 0,
      lowLightDays: 0,
      vitalityAtHarvest: null,
    })),
  };
}

type DayCounts = {
  hot: number;
  extremeHot: number;
  warmNight: number;
  coolNight: number;
  cold: number;
  frost: number;
  good: number;
  humidDay: number;
  /** 하루 평균 온도 (값이 하나도 없으면 null) */
  mean: number | null;
  /** 하루 온도차(낮 최고 − 밤 최저), 값이 없으면 0 */
  swing: number;
  lowLight: boolean;
  /** 그날 광량 합(mol/㎡), 기록이 없으면 null */
  lightMol?: number | null;
};

/** 하루(48칸)의 판정 시간 세기 */
function countDay(
  temps: (number | null)[],
  humidity: (number | null)[],
  light: (number | null)[],
): DayCounts {
  const r = GROWTH_RULES;
  const c: DayCounts = { hot: 0, extremeHot: 0, warmNight: 0, coolNight: 0, cold: 0, frost: 0, good: 0, humidDay: 0, mean: null, swing: 0, lowLight: false };
  let tempSum = 0;
  let tempN = 0;
  let dayMax = -Infinity;
  let nightMin = Infinity;
  let lightMol = 0;
  let lightSeen = false;
  for (let s = 0; s < temps.length; s++) {
    const hour = s * HOURS_PER_SLOT;
    const isDay = hour >= r.dayStartHour && hour < r.dayEndHour;
    const t = temps[s];
    const h = humidity[s];
    const l = light[s];
    if (t !== null && t !== undefined) {
      if (isDay && t >= 30) c.hot += HOURS_PER_SLOT;
      if (isDay && t >= 35) c.extremeHot += HOURS_PER_SLOT;
      if (!isDay && t >= 20) c.warmNight += HOURS_PER_SLOT;
      if (!isDay && t <= 15) c.coolNight += HOURS_PER_SLOT;
      if (t <= 10) c.cold += HOURS_PER_SLOT;
      if (t <= 5) c.frost += HOURS_PER_SLOT;
      if ((isDay && t >= 25 && t <= 28) || (!isDay && t >= 15 && t <= 18)) c.good += HOURS_PER_SLOT;
      tempSum += t;
      tempN += 1;
      if (isDay) dayMax = Math.max(dayMax, t);
      else nightMin = Math.min(nightMin, t);
    }
    if (isDay && h !== null && h !== undefined && h >= 70) c.humidDay += HOURS_PER_SLOT;
    if (l !== null && l !== undefined) {
      lightMol += (l * HOURS_PER_SLOT * 3600) / 1_000_000;
      lightSeen = true;
    }
  }
  c.lowLight = lightSeen && lightMol < r.lowLightDli;
  c.lightMol = lightSeen ? lightMol : null;
  if (dayMax > -Infinity && nightMin < Infinity) c.swing = dayMax - nightMin;
  if (tempN > 0) c.mean = tempSum / tempN;
  return c;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/**
 * 한 주 생육을 진행한다.
 * @param cards 그 주에 고른 할 일 카드. 비워 두면 "실제 농부의 관리만" 한 온실
 * @param choice 그 주 위기 선택 (있으면)
 * 날짜(개화·수확)는 달력대로 진행하고, 착과율·기형과·열과·빛 부족·수분·곁순·활력이 이 주 환경과 관리로 바뀜.
 */
export function growWeek(
  growth: GrowthState,
  weekData: WeekData,
  cards: CardId[] = [],
  choice?: EventChoice,
): { growth: GrowthState; report: GrowthWeekReport } {
  const r = GROWTH_RULES;
  const F = r.fruitsPerTruss;
  const trusses = growth.trusses.map((t) => ({ ...t }));
  let vitality = growth.vitality;
  const startVitality = vitality;
  let lightHistory = growth.lightHistory ?? [];

  // 내 선택을 더한 환경 (실측 + 카드 효과)
  const env = adjustEnvironment(weekData, cards, choice);
  const temps = env.temp;

  // 주 시작: 물 주기·곁순 따기. 마른 상태에서 물을 주면 익을 무렵 열매가 한꺼번에 불어나 터짐(급수 열과)
  const surge = cards.includes('water') && growth.water < r.dryBelow;
  let water = Math.min(100, growth.water + (cards.includes('water') ? r.waterAdd : 0));
  const suckerWeeks = cards.includes('prune') ? 0 : growth.suckerWeeks + 1;
  const suckerPenalty = Math.max(0, Math.min(suckerWeeks, r.suckerMaxWeeks) - r.suckerFreeWeeks) * r.suckerVitalityPerDayPerWeek;
  let dryDays = 0;
  let wetDays = 0;
  const dayBase = (weekData.week - 1) * 7;
  const milestones: string[] = [];
  const losses = { heat: 0, warmNight: 0, cold: 0, crack: 0 };
  const totals = { hot: 0, warmNight: 0, coolNight: 0, cold: 0, good: 0, humidDay: 0, crackDays: 0, lowLightDays: 0 };

  for (let d = 0; d < 7; d++) {
    const from = d * SLOTS_PER_DAY;
    const to = from + SLOTS_PER_DAY;
    if (from >= temps.length) break;
    const day = dayBase + d;
    const c = countDay(temps.slice(from, to), env.humidity.slice(from, to), env.light.slice(from, to));
    // 흐린 날: 최근 광량 기록이 쌓였으면 상대 기준으로 (12-23)
    if (c.lightMol != null) {
      if (lightHistory.length >= r.lowLightRefMinDays) {
        const sorted = [...lightHistory].sort((a, b) => a - b);
        const ref = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * r.lowLightRefQuantile))];
        c.lowLight = c.lightMol < ref * r.lowLightRatio;
      }
      lightHistory = [...lightHistory, c.lightMol].slice(-r.lowLightRefDays);
    }

    // 수분: 하루마다 마름 (더운 날 더 빨리)
    water = clamp(water - r.dailyDry - c.hot * r.dryPerHotHour, 0, 100);
    const dry = water < r.dryBelow;
    const wet = water > r.wetAbove;
    if (dry) dryDays += 1;
    if (wet) wetDays += 1;

    totals.hot += c.hot;
    totals.warmNight += c.warmNight;
    totals.coolNight += c.coolNight;
    totals.cold += c.cold;
    totals.good += c.good;
    totals.humidDay += c.humidDay;
    const crackDay = c.swing >= r.crackSwingC && c.humidDay >= r.crackHumidHours;
    if (crackDay) totals.crackDays += 1;
    if (c.lowLight) totals.lowLightDays += 1;

    vitality = clamp(
      vitality +
        c.good * r.goodHourVitality +
        c.hot * r.hotHourVitality +
        c.extremeHot * r.extremeHotHourVitality +
        c.cold * r.coldHourVitality +
        (dry ? r.dryVitalityPerDay : 0) +
        suckerPenalty,
      0,
      100,
    );

    for (const t of trusses) {
      if (day < t.flowerDay) continue;
      if (t.harvestDay !== null && day > t.harvestDay) continue;

      if (day === t.flowerDay && t.no > 1) milestones.push(t.no === trussCountOf(growth.calendar) ? `${t.no}화방 개화 · 적심` : `${t.no}화방 개화`);

      // 개화·착과 기간: 하루 평균 온도가 착과율을, 저온은 기형과를 바꿈
      if (day < t.flowerDay + r.setWindowDays) {
        if (c.mean !== null) {
          t.setTempSum = (t.setTempSum ?? 0) + c.mean;
          t.setTempDays = (t.setTempDays ?? 0) + 1;
        }
        // 기간 마지막 날 판정 (주를 넘어가는 화방도 있어 합을 화방에 쌓아 둠)
        if (day === t.flowerDay + r.setWindowDays - 1 && t.setTempDays) {
          const mean = (t.setTempSum ?? 0) / t.setTempDays;
          const cut = clamp((mean - r.heatSetMeanOk) / (r.heatSetMeanSevere - r.heatSetMeanOk), 0, 1) * r.heatSetMaxCut;
          const heatApplied = Math.min(r.baseSetRate * cut, r.baseSetRate - r.minSetRate) - t.heatLoss;
          t.heatLoss += heatApplied;
          t.setRate = r.baseSetRate - t.heatLoss - t.warmNightLoss;
          losses.heat += heatApplied * F;
        }

        const mal = Math.min(c.cold * r.coldMalformPerHour + c.frost * r.frostMalformPerHour, r.maxMalformed - t.malformed);
        t.malformed += mal;
        losses.cold += mal * t.setRate * F;
      }

      // 열매가 크는 동안: 빛 부족, 하루 평균 온도 (열매 크기의 온도 몫)
      if (day > t.flowerDay && c.lowLight) t.lowLightDays += 1;
      if (day > t.flowerDay && c.mean !== null) {
        t.growTempSum = (t.growTempSum ?? 0) + c.mean;
        t.growTempDays = (t.growTempDays ?? 0) + 1;
      }

      // 익을 무렵: 온도차 큰 습한 날과 급수(첫날 한 번)가 열과를 만듦. 흙이 너무 젖어 있으면 두 배
      if (t.harvestDay !== null && t.harvestDay - day < r.crackWindowDays) {
        const risk = (crackDay ? r.crackPerDay : 0) + (surge && day === dayBase ? r.crackOnSurge : 0);
        const crack = Math.min(risk * (wet ? r.wetCrackMultiplier : 1), r.maxCracked - t.cracked);
        t.cracked += crack;
        losses.crack += crack * t.setRate * F;
      }

      if (day === t.harvestDay) {
        t.vitalityAtHarvest = vitality;
        milestones.push(`${t.no}화방 수확`);
      }
    }
  }

  const round1 = (v: number) => Math.round(v * 10) / 10;
  return {
    growth: { ...growth, trusses, vitality, water, suckerWeeks, lightHistory },
    report: {
      week: weekData.week,
      stage: growthStageOfWeek(growth.calendar, weekData.week),
      hotHours: totals.hot,
      warmNightHours: totals.warmNight,
      coolNightHours: totals.coolNight,
      coldHours: totals.cold,
      goodHours: totals.good,
      humidDayHours: totals.humidDay,
      crackDays: totals.crackDays,
      lowLightDays: totals.lowLightDays,
      vitalityChange: round1(vitality - startVitality),
      water: Math.round(water),
      dryDays,
      wetDays,
      suckerWeeks,
      milestones,
      losses: {
        heat: round1(losses.heat),
        warmNight: round1(losses.warmNight),
        cold: round1(losses.cold),
        crack: round1(losses.crack),
      },
    },
  };
}

/* ─────────────── 3) 결과 ─────────────── */

/** 그 화방 열매 크기의 온도 몫 (0.5~1). 기록이 없으면(예전 저장본) 1 */
export function fruitHeatShare(t: { growTempSum?: number; growTempDays?: number }) {
  const r = GROWTH_RULES;
  if (!t.growTempDays) return 1;
  const mean = (t.growTempSum ?? 0) / t.growTempDays;
  return 1 - 0.5 * clamp((mean - r.fruitHeatOkC) / (r.fruitHeatHalfC - r.fruitHeatOkC), 0, 1);
}

/** 작기가 끝난 뒤 수확량 계산 (포기 1그루 기준) */
export function growthResult(growth: GrowthState): GrowthResult {
  const r = GROWTH_RULES;
  const F = r.fruitsPerTruss;
  const lostBy = { heat: 0, warmNight: 0, cold: 0, crack: 0, unripe: 0 };
  let harvested = 0;
  let marketable = 0;
  let premium = 0;
  let grams = 0;
  /** 상품으로 거둔 무게(g) */
  let premiumGrams = 0;
  /** 더위(온도 몫)로 작아진 무게(g), 활력(활력 몫)으로 작아진 무게(g) — 12-23 원인을 나눠 보여 주려고 */
  let heatSmallGrams = 0;
  let vitalitySmallGrams = 0;

  for (const t of growth.trusses) {
    lostBy.heat += t.heatLoss * F;
    lostBy.warmNight += t.warmNightLoss * F;
    const set = t.setRate * F;
    if (t.vitalityAtHarvest === null) {
      lostBy.unripe += set;
      continue;
    }
    harvested += set;
    const good = set * Math.max(0, 1 - t.malformed - t.cracked);
    lostBy.cold += set * t.malformed;
    lostBy.crack += set * t.cracked;
    marketable += good;
    const premiumShare = 1 - Math.min(r.maxLowLightPremiumLoss, t.lowLightDays * r.lowLightPremiumLossPerDay);
    const heatShare = fruitHeatShare(t);
    const vitalityShare = r.minFruitWeightRatio + ((1 - r.minFruitWeightRatio) * t.vitalityAtHarvest) / 100;
    const fruitG = r.fruitWeightG * heatShare * vitalityShare;
    premium += good * premiumShare;
    grams += good * fruitG;
    premiumGrams += good * premiumShare * fruitG;
    // 작아진 양 = 200g × (1 − 온도 몫 × 활력 몫) = 더위 몫 200g × (1 − 온도 몫) + 활력 몫 200g × 온도 몫 × (1 − 활력 몫)
    heatSmallGrams += good * r.fruitWeightG * (1 - heatShare);
    vitalitySmallGrams += good * r.fruitWeightG * heatShare * (1 - vitalityShare);
  }

  // 마지막 화방까지 못 피었으면(작기 상한) 피지 못한 화방도 못 거둔 열매로 셈
  const count = trussCountOf(growth.calendar);
  const missing = count - growth.trusses.length;
  lostBy.unripe += missing * r.baseSetRate * F;

  const potential = count * F * r.baseSetRate;
  /** 피해가 없고 활력 100일 때 수확량(g) */
  const potentialGrams = potential * r.fruitWeightG;
  const round1 = (v: number) => Math.round(v * 10) / 10;
  return {
    potentialFruits: round1(potential),
    potentialKg: Math.round(potentialGrams / 100) / 10,
    harvestedFruits: round1(harvested),
    marketableFruits: round1(marketable),
    premiumFruits: round1(premium),
    harvestPct: Math.round((grams / potentialGrams) * 100),
    premiumHarvestPct: Math.round((premiumGrams / potentialGrams) * 1000) / 10,
    sizeLossPct: Math.round((vitalitySmallGrams / potentialGrams) * 1000) / 10,
    heatSizeLossPct: Math.round((heatSmallGrams / potentialGrams) * 1000) / 10,
    premiumPct: marketable ? Math.round((premium / marketable) * 100) : 0,
    yieldKg: Math.round(grams / 100) / 10,
    lostBy: {
      heat: round1(lostBy.heat),
      warmNight: round1(lostBy.warmNight),
      cold: round1(lostBy.cold),
      crack: round1(lostBy.crack),
      unripe: round1(lostBy.unripe),
    },
  };
}
