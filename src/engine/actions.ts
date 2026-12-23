/**
 * 할 일 카드·위기 선택이 온실 환경에 주는 효과 (담당: 박서우)
 *
 * 기준: 기획서 v0.6 6.3 (농촌진흥청 기상재해 대응기술 가이드북, 파주 데이터 분석)
 *
 * 카드와 위기 선택은 모두 "효과(EffectId)"로 바뀌어 계산됩니다.
 * - 같은 효과는 한 번만: 카드와 위기 선택에 같은 효과가 있어도 한 번만 적용
 * - 같은 계열은 강한 것 하나만: 환기(카드)와 환기 최대(위기 선택)는 같은 "환기" 계열이라 환기 최대만 적용
 * - 위기 선택에 이미 들어 있는 카드는 cardsCoveredBy로 알려 줘서 화면이 비활성화함
 *
 *   효과        출처          좋은 점                               나쁜 점
 *   vent        카드·위기     낮 25°C↑ -3°C(32°C↑는 -2°C), 낮 습도↓    선선한 낮(18°C 미만)엔 -1.5°C
 *                             밤 20°C↑ -1°C (야간 환기)                 추운 밤(15°C 미만)엔 -1°C
 *   ventMax     위기(폭염)    vent와 같되 밤 20°C↑ -2°C                 vent와 같음
 *   shade       카드·위기     한낮 30°C↑ -4°C, 25°C↑ -2°C              낮 빛 절반
 *   curtain     카드·위기     밤 +2°C, 결로↓(병해충 쪽 판정)            따뜻한 밤엔 밤 고온
 *   lighting    카드·위기     낮 빛 보충                               빛이 충분하면 효과 없음
 *   fog         위기(폭염)    한낮 28°C↑ -4°C                          낮 습도↑
 *   heater      위기(저온)    15°C 아래인 칸을 +4°C (15°C까지), 습도↓   (연료비)
 *   (12-07 서우님 확인 후 반영, 최준원)
 *   - 난방: 열을 넣어 공기를 데운 만큼 상대습도가 내려감 → Magnus 식으로 다시 계산 (예: 12°C·95% → 15°C·78%)
 *   - 커튼: 열이 빠져나가는 걸 막을 뿐이고 환기도 줄어 공기 습도는 그대로 둠(전에는 +5%p, 뺌).
 *     대신 밤에 잎이 차가워지는 걸 막아 결로가 덜 맺힘 → 병해충 쪽(pest.ts CURTAIN_NIGHT_WET_RH)에서 "결로 위험↓"로 판정
 *   leafThin    위기(고습)    하루 종일 습도↓ (통풍)                   -
 *   cleanFilm   위기(일조)    낮 빛 1.3배                              -
 *   물 주기·곁순 따기는 환경이 아니라 작물 상태(수분·곁순)를 바꾸므로 growth.ts에서 계산
 *
 * 숫자 중 6.3에 있는 것: 차광 최대 4°C, 포그 4~5°C, 보온 커튼(폴리에틸렌) 1~2°C, 여름 환기 2~3°C.
 * 나머지는 게임 설정값 (화면에는 숫자 대신 "↓/↑, 조금/많이"로 보여 줌).
 */
import { DAY_START_HOUR, NIGHT_START_HOUR } from './day-night';
import type { CardId, EffectId, EventChoice, WeekData } from './types';

const SLOTS_PER_DAY = 48;

/** 30분 간격 환경값 묶음 (한 주 = 336칸) */
export type WeekEnvironment = {
  temp: (number | null)[];
  humidity: (number | null)[];
  /** 광량 μmol/m²/s */
  light: (number | null)[];
};

/** 효과 크기 (게임 설정값 포함, 밸런스 조정 때 여기만 고침) */
export const ACTION_RULES = {
  /** 낮 시간 (생육 판정과 같게 6~18시, 12-22 day-night.ts로 통일) */
  dayStartHour: DAY_START_HOUR,
  dayEndHour: NIGHT_START_HOUR,
  /** 한낮 (차광·포그가 듣는 시간) */
  noonStartHour: 10,
  noonEndHour: 17,
  /** 여러 효과를 겹쳐도 낮에 이만큼보다 더 식히지는 않음 */
  maxDayCool: 6,

  vent: {
    openAbove: 25,
    cool: 3,
    /** 이 온도 이상이면 바깥도 더워 효과가 작음 (6.3 "여름 안팎 차이 2~3°C") */
    hotOutsideAbove: 32,
    coolWhenHotOutside: 2,
    /** 이 온도 아래인 낮에 열면 찬 바람이 들어옴 */
    chillBelow: 18,
    chill: 1.5,
    humidityDrop: 10,
    humidityFloor: 40,
  },
  /**
   * 야간 환기: 밤에 20°C 이상이면 식힘. 환기 카드는 -1°C, 위기 선택 "환기만 최대로"는 -2°C (같은 계열이라 강한 쪽만).
   * 밤 15°C 아래인데 열면 찬 바람이 들어와 -1°C (꽃샘추위·초겨울 주엔 손해)
   */
  nightVent: { above: 20, cool: 1, coolMax: 2, chillBelow: 15, chill: 1 },
  shade: { coolHot: 4, coolWarm: 2, coolMild: 1, lightKeep: 0.5 },
  curtain: { warm: 2 },
  lighting: { add: 60 },
  fog: { above: 28, cool: 4, humidityRise: 10 },
  heater: { below: 15, warm: 4 },
  leafThin: { humidityDrop: 5 },
  cleanFilm: { lightGain: 1.3 },
};

/** 포화수증기압(hPa), Magnus 식 */
function satVapor(t: number) {
  return 6.112 * Math.exp((17.62 * t) / (243.12 + t));
}

/** 카드 → 효과 (물 주기·곁순 따기는 환경 효과 없음) */
const CARD_EFFECT: Partial<Record<CardId, EffectId>> = {
  vent: 'vent',
  shade: 'shade',
  curtain: 'curtain',
  lighting: 'lighting',
};

/** 같은 계열이면 뒤에 있는 것(더 강한 것)만 적용 */
const FAMILIES: EffectId[][] = [['vent', 'ventMax']];

/** 카드와 위기 선택을 합친 효과 목록 (같은 효과 한 번, 같은 계열은 강한 것 하나) */
export function resolveEffects(cards: CardId[], choice?: EventChoice): Set<EffectId> {
  const set = new Set<EffectId>();
  for (const c of cards) {
    const e = CARD_EFFECT[c];
    if (e) set.add(e);
  }
  for (const e of choice?.effects ?? []) set.add(e);
  for (const family of FAMILIES) {
    const present = family.filter((e) => set.has(e));
    for (const weaker of present.slice(0, -1)) set.delete(weaker);
  }
  return set;
}

/** 위기 선택에 이미 들어 있어서 고를 필요가 없는 카드 (화면에서 비활성화) */
export function cardsCoveredBy(choice?: EventChoice): CardId[] {
  if (!choice) return [];
  const covered = new Set<EffectId>(choice.effects);
  for (const family of FAMILIES) {
    let strongest = -1;
    family.forEach((e, i) => {
      if (covered.has(e)) strongest = i;
    });
    family.slice(0, Math.max(0, strongest)).forEach((e) => covered.add(e));
  }
  return (Object.keys(CARD_EFFECT) as CardId[]).filter((c) => covered.has(CARD_EFFECT[c] as EffectId));
}

/**
 * 한 주에 고를 수 있는 할 일 카드 수: 항상 2장.
 * 위기(특별 이벤트)가 있는 주는 위기 대응 선택이 1장 더해지는 것(합 3장) — 12-09 사용자 결정, 예전엔 위기 주 할 일 카드 3장 + 위기 선택
 */
export function cardSlots(_week: Pick<WeekData, 'event'>) {
  return 2;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/**
 * 고른 카드(와 위기 선택)를 더한 "내 온실" 환경.
 * 실측(실제 농부의 관리) 위에 내 선택의 효과를 더한 값입니다.
 * 생육 로직(growWeek)과 병해충 로직이 같은 값을 쓰도록 이 함수 하나로 계산합니다.
 * 효과가 들어가지 않은 칸은 실측 값을 그대로 둡니다(반올림도 하지 않음).
 */
export function adjustEnvironment(env: WeekEnvironment, cards: CardId[], choice?: EventChoice): WeekEnvironment {
  const r = ACTION_RULES;
  const fx = resolveEffects(cards, choice);
  const vent = fx.has('vent') || fx.has('ventMax');

  const temp: (number | null)[] = [];
  const humidity: (number | null)[] = [];
  const light: (number | null)[] = [];

  for (let i = 0; i < env.temp.length; i++) {
    const hour = (i % SLOTS_PER_DAY) / 2;
    const isDay = hour >= r.dayStartHour && hour < r.dayEndHour;
    const isNoon = hour >= r.noonStartHour && hour < r.noonEndHour;
    const t0 = env.temp[i];
    const h0 = env.humidity[i] ?? null;
    const l0 = env.light[i] ?? null;

    // 온도: 판단 기준은 모두 원래 온도 t0 (효과 순서와 상관없게)
    let t = t0;
    /** 난방으로 데우기 전 온도와 데운 양 (습도 다시 계산용, 커튼은 습도를 바꾸지 않음) */
    let heatFrom = 0;
    let heatBy = 0;
    if (t0 !== null) {
      let cool = 0;
      let warm = 0;
      if (vent && isDay) {
        if (t0 > r.vent.openAbove) cool += Math.min(t0 - r.vent.openAbove, t0 >= r.vent.hotOutsideAbove ? r.vent.coolWhenHotOutside : r.vent.cool);
        else if (t0 < r.vent.chillBelow) cool += r.vent.chill;
      }
      if (vent && !isDay) {
        if (t0 >= r.nightVent.above) cool += fx.has('ventMax') ? r.nightVent.coolMax : r.nightVent.cool;
        else if (t0 < r.nightVent.chillBelow) cool += r.nightVent.chill;
      }
      if (fx.has('shade') && isNoon) cool += t0 >= 30 ? r.shade.coolHot : t0 >= 25 ? r.shade.coolWarm : r.shade.coolMild;
      if (fx.has('fog') && isNoon && t0 >= r.fog.above) cool += r.fog.cool;
      if (isDay) cool = Math.min(cool, r.maxDayCool);
      if (fx.has('curtain') && !isDay) warm += r.curtain.warm;
      if (fx.has('heater') && t0 < r.heater.below) heatBy = Math.min(r.heater.warm, r.heater.below - t0);
      heatFrom = t0 - cool + warm;
      warm += heatBy;
      if (cool || warm) t = round1(t0 - cool + warm);
    }

    // 습도
    let h = h0;
    if (h0 !== null) {
      let dh = 0;
      if (vent && isDay) dh -= r.vent.humidityDrop;
      if (fx.has('leafThin')) dh -= r.leafThin.humidityDrop;
      if (fx.has('fog') && isNoon) dh += r.fog.humidityRise;
      if (dh) h = round1(Math.min(100, Math.max(dh < 0 ? Math.min(h0, r.vent.humidityFloor) : 0, h0 + dh)));
      // 난방으로 데운 만큼 상대습도 ↓ (같은 수증기량, Magnus)
      if (heatBy > 0 && h !== null) h = round1(Math.max(0, Math.min(100, (h * satVapor(heatFrom)) / satVapor(heatFrom + heatBy))));
    }

    // 광량 (낮에만)
    let l = l0;
    if (l0 !== null && isDay) {
      let v = l0;
      if (fx.has('cleanFilm')) v *= r.cleanFilm.lightGain;
      if (fx.has('shade')) v *= r.shade.lightKeep;
      if (fx.has('lighting')) v += r.lighting.add;
      if (v !== l0) l = round1(v);
    }

    temp.push(t);
    humidity.push(h);
    light.push(l);
  }
  return { temp, humidity, light };
}

/** 그래프의 "내 선택" 온도 선 (화면용, adjustEnvironment의 온도만) */
export function adjustTemps(temps: (number | null)[], cards: CardId[], choice?: EventChoice) {
  const empty = temps.map(() => null);
  return adjustEnvironment({ temp: temps, humidity: empty, light: empty }, cards, choice).temp;
}

/**
 * 물 주기와 곁순 따기를 한 주씩 번갈아 함 (한 주에 카드 1장). 게임 설정값.
 * 12-09부터 등급·결과 화면의 비교 기준으로는 쓰지 않음(등급은 내 상품 수확률만으로).
 * 모범 대응(suggestCards)의 물·곁순 순서와 생육 점검(scripts/check-growth.mts)에만 씀.
 */
export function basicCareCards(week: number): CardId[] {
  return week % 2 === 1 ? ['water'] : ['prune'];
}

/** 그 주 실측에서 플레이어가 그래프로 볼 수 있는 신호 (추천·멘토 조언용) */
export function weekSigns(week: WeekData) {
  const r = ACTION_RULES;
  let hot = 0;
  let warmNight = 0;
  let cold = 0;
  let humidDay = 0;
  let darkDays = 0;
  for (let d = 0; d < 7; d++) {
    let mol = 0;
    let seen = false;
    for (let s = 0; s < SLOTS_PER_DAY; s++) {
      const i = d * SLOTS_PER_DAY + s;
      const hour = s / 2;
      const isDay = hour >= r.dayStartHour && hour < r.dayEndHour;
      const t = week.temp[i];
      const h = week.humidity[i];
      const l = week.light[i];
      if (t != null && isDay && t >= 30) hot += 0.5;
      if (t != null && !isDay && t >= 20) warmNight += 0.5;
      if (t != null && t <= 10) cold += 0.5;
      if (h != null && isDay && h >= 70) humidDay += 0.5;
      if (l != null) {
        mol += (l * 1800) / 1_000_000;
        seen = true;
      }
    }
    if (seen && mol < 1) darkDays += 1;
  }
  return { hot, warmNight, cold, humidDay, darkDays };
}

/**
 * 추천 카드: 기본 관리 1장 + 그 주 날씨를 보고 남은 칸만큼 (위기 선택에 이미 든 카드는 빼고).
 * 등급의 "모범 대응" 기준이자, 멘토 조언에 쓸 수 있는 규칙. 게임 설정값.
 *   낮 30°C 이상 8시간↑ → 환기·차광 / 10°C 이하 5시간↑ → 보온 커튼
 *   낮 습도 70%↑ 40시간↑ 또는 밤 20°C↑ 20시간↑ → 환기 / 빛 부족한 날 3일↑ → 보광
 */
export function suggestCards(week: WeekData, choice?: EventChoice): CardId[] {
  const s = weekSigns(week);
  const covered = cardsCoveredBy(choice);
  const wants: CardId[] = [];
  if (s.hot >= 8) wants.push('vent', 'shade');
  else if (s.cold >= 5) wants.push('curtain');
  else if (s.humidDay >= 40 || s.warmNight >= 20) wants.push('vent');
  if (s.darkDays >= 3) wants.push('lighting');
  const picks = [...basicCareCards(week.week), ...wants.filter((c) => !covered.includes(c))];
  return picks.slice(0, cardSlots(week));
}
