import { START_BUDGET } from './cards';
import { EVENT_CHOICES } from './event-choices';
import { gameOutcome, gradeGame } from './grade';
import { FRUIT_ROT, pestLesson, pestLossCauses, RISK_NAME, type RiskId } from './pest';
import type { EventKind, GameState, GameSummary, GrowthWeekReport } from './types';

/** 포기 피해 원인 설명 */
const PLANT_WORD: Partial<Record<RiskId, string>> = {
  tylcv: '바이러스에 걸려',
  tswv: '바이러스에 걸려',
  cmv: '바이러스에 걸려',
  mosaic: '바이러스에 걸려',
  bacterialWilt: '시들어',
  rootRot: '뿌리가 썩어',
};

/**
 * 위기 이벤트 원인 설명 (12-03 최준원, 사용자 "원인분석 멘트가 이상하다, 교육적으로")
 * 원리: 기획서 6.1 토마토 재배 기준(제주특별자치도농업기술원 과채류 자료, 농촌진흥청 기상재해 대응 가이드북)
 */
const EVENT_WHY: Record<EventKind, string> = {
  heat: '낮 온도가 30°C를 넘으면 꽃가루가 약해져 열매가 잘 맺히지 않고 꽃이 떨어져요.',
  cold: '밤 온도가 10°C 아래로 내려가면 생육이 멈추고, 더 내려가면 모양이 나쁜 열매가 늘어요.',
  humid: '습도가 높은 날이 이어지면 잎과 열매가 젖어 잿빛곰팡이병·역병이 잘 생겨요.',
  dark: '빛이 모자라면 광합성이 줄어 열매가 덜 자라고 색과 맛이 늦게 들어요.',
};

/** 생육 원인 (growth.ts growWeek report.losses) → 원인 분석 한 줄 */
type GrowthCause = keyof GrowthWeekReport['losses'];
const GROWTH_CAUSE: Record<GrowthCause, { kind: EventKind; title: string; detail: string }> = {
  heat: { kind: 'heat', title: '한낮 고온', detail: '꽃 필 때 30°C를 넘는 시간이 길어 꽃가루가 약해지고 열매가 덜 맺혔어요.' },
  warmNight: { kind: 'heat', title: '밤 고온', detail: '꽃 필 때 밤에도 20°C를 넘어 열매가 덜 맺혔어요. 따뜻한 밤엔 보온 커튼을 걷어요.' },
  cold: { kind: 'cold', title: '저온 기형과', detail: '꽃 필 때 10°C 아래로 내려가 모양이 나쁜 열매가 늘었어요.' },
  crack: { kind: 'humid', title: '열과', detail: '익을 무렵 낮엔 덥고 습하다가 밤에 식는(하루 온도차 15℃↑) 날이나, 마른 뒤 물을 한꺼번에 준 주에 열매가 터졌어요. 흙이 너무 젖어 있으면 더 잘 터져요.' },
};

function eventLesson(kind: EventKind, choiceId: string, lossPct: number) {
  const mine = EVENT_CHOICES[kind].find((c) => c.id === choiceId);
  const how = mine ? `내 대응 ‘${mine.label}’.` : '이 주엔 따로 대응하지 않았어요.';
  const result = lossPct >= 1 ? ` 이 주에 수확의 ${lossPct}%만큼 열매를 잃었어요.` : ' 이 주의 열매 피해는 거의 없었어요.';
  return `${EVENT_WHY[kind]} ${how}${result}`;
}

const round = (v: number) => Math.round(v);

/**
 * 결과 화면 요약 (12-09 로직 합치기: 생육 + 병해충)
 * - 수확률 = 생육 수확률(무게 기준) × (1 − 병해충 수확 감소), 상품 비율 = 생육 상품 비율 − 병해충 흠 (grade.ts gameOutcome)
 * - 원인 = 생육이 주마다 계산한 잃은 열매(고온·밤 고온·저온 기형과·열과) + 병해충별 피해 + 덜 익은 열매
 *   생육 원인의 % = 잃은 열매 수 ÷ 피해 없을 때 열매 수 (열매 수 기준이라 무게 기준 수확률과 조금 다를 수 있음)
 * - 등급 = 상품 수확률(상품으로 거둔 양 ÷ 피해 없이 다 거뒀을 때 양)만으로, 모든 조합 같은 기준 (grade.ts gradeGame)
 */
export function summarize(state: GameState): GameSummary {
  const outcome = gameOutcome(state);
  const potential = Math.max(1, outcome.growth.potentialFruits);
  const toPct = (fruits: number) => (fruits / potential) * 100;
  const losses: GameSummary['losses'] = [];

  for (const l of state.log) {
    const lost = l.growth.losses;
    if (l.event) {
      // 위기 주: 그 주 생육 피해를 모두 위기 한 줄로 (피해가 없어도 "겪은 위기"로 보여 줌)
      const lossPct = round(toPct(lost.heat + lost.warmNight + lost.cold + lost.crack));
      losses.push({
        week: l.week,
        kind: l.event.kind,
        title: l.event.title,
        detail: eventLesson(l.event.kind, l.event.choiceId, lossPct),
        lossPct,
      });
      continue;
    }
    for (const cause of Object.keys(GROWTH_CAUSE) as GrowthCause[]) {
      const lossPct = round(toPct(lost[cause]));
      if (lossPct < 1) continue;
      const c = GROWTH_CAUSE[cause];
      losses.push({ week: l.week, kind: c.kind, title: c.title, detail: c.detail, lossPct });
    }
  }

  // 더위로 열매가 작아진 만큼 (12-23: 열매 크기의 온도 몫, 그 화방에만). 낮 고온 시간이 가장 길었던 주에 표시
  const hotSmall = round(outcome.growth.heatSizeLossPct);
  if (hotSmall >= 1) {
    const hottest = state.log.reduce((a, b) => (b.growth.hotHours > a.growth.hotHours ? b : a), state.log[0]);
    losses.push({
      week: hottest?.week ?? 1,
      kind: 'heat',
      title: '더위로 열매가 작아짐',
      detail: '열매가 크는 동안 하루 평균 온도가 25°C를 넘으면 호흡으로 쓰는 양이 늘어 열매가 덜 커요(33°C면 절반). 환기·차광으로 한낮 온도를 낮춰요.',
      lossPct: hotSmall,
    });
  }

  // 활력이 낮아 열매가 작아진 만큼 (물 부족으로 시듦, 곁순 방치, 저온). 처음 마른 주 또는 활력이 가장 낮았던 주에 표시
  const small = round(outcome.growth.sizeLossPct);
  if (small >= 1) {
    const dryWeek = state.log.find((l) => l.growth.dryDays > 0);
    const lowest = state.log.reduce((a, b) => (b.growth.vitalityChange < a.growth.vitalityChange ? b : a), state.log[0]);
    losses.push({
      week: (dryWeek ?? lowest)?.week ?? 1,
      kind: 'water',
      title: dryWeek ? '물 부족으로 열매가 작아짐' : '활력이 떨어져 열매가 작아짐',
      detail: dryWeek
        ? '흙이 마른 날이 이어져 포기가 시들고 활력이 떨어져, 열매가 덜 컸어요. 물 주기는 매주 챙겨야 해요.'
        : '곁순을 오래 두거나 추운 날이 이어져 활력이 떨어져, 열매가 덜 컸어요.',
      lossPct: small,
    });
  }

  // 작기 상한까지 못 익은 열매
  const unripe = round(toPct(outcome.growth.lostBy.unripe));
  if (unripe >= 1) {
    losses.push({
      week: state.growth.calendar.totalWeeks,
      kind: 'cold',
      title: '다 익지 못한 열매',
      detail: '작기가 끝날 때까지 온도가 낮아 위쪽 화방 열매가 다 익지 못했어요.',
      lossPct: unripe,
    });
  }

  // 병해충 피해 (담당: 최준원, src/engine/pest.ts): 잎 피해·감염 포기·열매 썩음으로 덜 자란 만큼. 병해충마다 한 줄
  for (const c of pestLossCauses(state.pest)) {
    if (c.lossPct < 1) continue;
    const name = RISK_NAME[c.id];
    const outbreak = state.pest.outbreaks.includes(c.id);
    losses.push({
      week: Math.ceil(c.firstDay / 7),
      kind: 'pest',
      title: outbreak ? `${name} 발생` : name,
      // 무엇이 상했는지 + 원리·막는 법 (플레이 중 박 농부는 힌트만, 해설은 여기서)
      detail:
        (c.kind === 'plant'
          ? `포기의 ${Math.round(c.peak)}%가 ${PLANT_WORD[c.id] ?? '상해'} 더 자라지 못했어요.`
          : c.kind === 'leaf'
            ? `잎이 최대 ${Math.round(c.peak)}% 상해서 광합성이 줄고 열매가 덜 자랐어요.${FRUIT_ROT[c.id] ? ' 열매도 일부 썩었어요.' : ''}`
            : '열매가 달린 뒤 일부가 썩었어요.') + ` ${pestLesson(c.id)}`,
      lossPct: Math.round(c.lossPct),
    });
  }
  losses.sort((a, b) => b.lossPct - a.lossPct);

  const crisisWeeks = state.log.filter((l) => l.event);
  // 위기 대응: 그 주에 효과가 있는 대응(그냥 두기·대응 안 함이 아닌 것)을 고른 수
  const crisisHandled = crisisWeeks.filter((l) => {
    const choice = EVENT_CHOICES[l.event!.kind].find((c) => c.id === l.event!.choiceId);
    return !!choice && choice.effects.length > 0;
  }).length;

  return {
    grade: gradeGame(state).grade,
    harvestPct: round(outcome.harvestPct),
    qualityPct: round(outcome.premiumPct),
    premiumHarvestPct: round(outcome.premiumHarvestPct),
    budgetLeft: state.budget,
    budgetUsed: START_BUDGET - state.budget,
    crisisHandled,
    crisisTotal: crisisWeeks.length,
    losses: losses.slice(0, 5),
    lessons: state.dex,
  };
}
