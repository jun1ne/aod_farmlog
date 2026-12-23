/**
 * 온실 구조(단동/연동·피복·보온커튼)에 따른 값 (담당: 박서우, 12-14)
 *
 * 화면 없는 계산만. 난방비 계산·내 온실 만들기(src/sim/greenhouse.ts, 담당 최준원)가 불러 쓰도록 만듦.
 *
 * [근거 A] 난방부하계수 (kcal/㎡·h·℃, 피복 면적 기준) — 농사로(농촌진흥청) "보온방법 및 피복자재별 열절감" 표 1
 *   (원전: 이병일 외 1994 신제 시설원예학, 일본시설원예협회 1987 시설원예핸드북)
 * [근거 B] 표준 온실 치수 — 원예특작시설 내재해형 규격 설계도·시방서(농림수산식품부 고시 제2010-128호):
 *   단동 10-단동-2 폭 7.0 m·동고 3.3 m, 옛 단동 규격 측고 1.1~1.7 m·길이 97 m,
 *   연동 07-자동화-1(1-2W형) 폭 7.0 m·동고 4.7 m, 측고 2.8 m
 * [근거 C] 농진청 스마트팜 현장 농가 데이터 분석(12-14, 박서우):
 *   - 난방이 필요 없는 밤(바깥 15~25℃) 새벽 온실 안 − 바깥: 대표 농가 4곳 −2.1~+1.8℃, 비닐온실 전 작물 중간값 0~1℃
 *   - 단동 − 연동(같은 작물·계절, 비닐온실 수백 작기): 하루 온도 폭 약 +1~3℃, 습도 3~8%p 낮음
 */

export type Structure = 'multi' | 'single';
export type Cover = 'vinyl' | 'glass';
/** 보온커튼 종류: 없음 / PE 1층 / 알루미늄 증착 1층 / PE+알루미늄 2층 [근거 A] */
export type Curtain = 'none' | 'pe1' | 'al1' | 'peAl2';

/** kcal → W */
export const KCAL_TO_W = 1.163;

/** [근거 A] 난방부하계수 kcal/㎡·h·℃ (피복 면적 1㎡, 안팎 온도차 1℃, 1시간) */
export const HEAT_LOSS_KCAL: Record<Cover, Record<Curtain, number>> = {
  vinyl: { none: 5.7, pe1: 4.0, al1: 2.9, peAl2: 2.0 },
  glass: { none: 5.3, pe1: 3.7, al1: 2.7, peAl2: 1.9 },
};

/** [근거 A] 표에 적힌 열절감률(%) — 화면 설명용 */
export const CURTAIN_SAVING_PCT: Record<Curtain, number> = { none: 0, pe1: 30, al1: 50, peAl2: 65 };

/** [근거 B] 표준 온실 치수 (m). 단동 측고 1.5 m는 옛 규격 1.1~1.7 m의 중간 (게임 설정값) */
export const HOUSE_DIMS = {
  single: { span: 7, side: 1.5, ridge: 3.3, length: 97 },
  multi: { span: 7, side: 2.8, ridge: 4.7 },
} as const;

/** 원호 지붕 한 칸: 길이 방향 1 m당 지붕 길이와 박공(앞뒤 끝) 한 면의 활꼴 넓이 */
function archOf(span: number, rise: number) {
  const r = (span * span / 4 + rise * rise) / (2 * rise);
  const half = Math.asin(span / 2 / r);
  return { arc: 2 * r * half, segment: (r * r * (2 * half - Math.sin(2 * half))) / 2 };
}

/**
 * 연동 온실 배치 (게임 설정값): 길이 ÷ 폭이 1.5쯤 되게 동 수를 정함.
 * 예) 1,000㎡ → 4동(28 m) × 36 m, 3,300㎡ → 7동(49 m) × 67 m
 */
export function multiLayout(areaM2: number) {
  const spans = Math.max(2, Math.round(Math.sqrt(areaM2 / 1.5) / HOUSE_DIMS.multi.span));
  const width = spans * HOUSE_DIMS.multi.span;
  return { spans, width, length: areaM2 / width };
}

/**
 * 피복 면적 ÷ 바닥 면적 [근거 B 치수로 직접 계산]. 열이 빠져나가는 겉넓이가 바닥보다 몇 배인지.
 * 단동은 같은 동을 여러 개 짓는 것이라 면적과 상관없이 약 1.65,
 * 연동은 커질수록 겉넓이 비율이 줄어 1,000㎡ 약 1.62 → 3,300㎡ 약 1.42 (지금 greenhouse.ts의 고정값 1.4는 큰 연동에 해당)
 */
export function coverRatio(structure: Structure, areaM2: number) {
  if (structure === 'single') {
    const d = HOUSE_DIMS.single;
    const a = archOf(d.span, d.ridge - d.side);
    const floor = d.span * d.length;
    const cover = (a.arc + 2 * d.side) * d.length + 2 * (d.span * d.side + a.segment);
    return cover / floor;
  }
  const d = HOUSE_DIMS.multi;
  const { spans, width, length } = multiLayout(areaM2);
  const a = archOf(d.span, d.ridge - d.side);
  const cover = (spans * a.arc + 2 * d.side) * length + 2 * (width * d.side + spans * a.segment);
  return cover / (width * length);
}

/**
 * 한 시간 동안 빠져나가는 열 (kcal) = 난방부하계수 × 피복 면적 × (목표 온도 − 바깥 온도) [근거 A]
 * 난방기가 이만큼 채워야 목표 온도를 지킴. 바깥이 더 따뜻하면 0.
 * 틈새 환기·땅으로 빠지는 열은 넣지 않음 (관류열이 전체 열손실의 60~100% — 게임에서는 관류만)
 */
export function heatLossKcalPerHour(
  p: { structure: Structure; cover: Cover; curtain: Curtain; areaM2: number },
  target: number,
  outside: number,
) {
  const dT = target - outside;
  if (dT <= 0) return 0;
  return HEAT_LOSS_KCAL[p.cover][p.curtain] * coverRatio(p.structure, p.areaM2) * p.areaM2 * dT;
}

/**
 * 난방을 안 할 때 밤 온실 안 온도 = 바깥 + 이 값 [근거 C, 게임 설정값 1℃].
 * 농진청 농가 기록은 이미 난방한 온도라서, 난방을 끄거나 목표를 낮추면 이 값으로 계산해야 함
 */
export const UNHEATED_NIGHT_OFFSET = 1;

/** 난방 없이 보온커튼만 닫았을 때 밤 온도가 덜 떨어지는 정도 ℃ (게임 설정값 — 최준원 greenhouse.ts와 같은 값) */
export const CURTAIN_ONLY_NIGHT_GAIN = 1;

/**
 * 단동을 골랐을 때 연동(농진청 대표 농가, 모두 비닐 연동) 기록에 더하는 보정 [근거 C 방향, 크기는 게임 설정값]
 * - 하루 온도 폭이 약 1.5℃ 넓어짐: 낮(6~18시)은 +0.75℃, 밤은 −0.75℃ (12-22: "해 있는 시간"에서 낮·밤 시간대로 통일)
 * - 습도는 4%p 낮음 (옆창 환기가 잘 됨). 파주 데이터(단동이 더 습함)와 반대 — 파주는 관리 방식 차이로 봄
 */
export const SINGLE_SPAN = { dayAdd: 0.75, nightAdd: -0.75, humidityAdd: -4 } as const;

/** 단동 보정을 한 시간 값에 적용. daylight = 낮 시간인지 (6~18시, day-night.ts) */
export function singleSpanAdjust(temp: number, humidity: number | null, daylight: boolean) {
  return {
    temp: temp + (daylight ? SINGLE_SPAN.dayAdd : SINGLE_SPAN.nightAdd),
    humidity: humidity === null ? null : Math.max(0, Math.min(100, humidity + SINGLE_SPAN.humidityAdd)),
  };
}
