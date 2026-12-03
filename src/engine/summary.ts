import { START_BUDGET } from './cards';
import { FRUIT_ROT, pestDamageSummary, pestLesson, pestLossCauses, RISK_NAME, type RiskId } from './pest';
import type { GameState, GameSummary } from './types';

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
 * 결과 화면 요약 (등급·수확률·원인 분석)
 * ⚠ 임시 계산. 기획서 7장 방식(착과율·상품 비율·위기 대응 합산, KAMIS 시세 매출)으로 박서우가 바꿈
 */
export function summarize(state: GameState): GameSummary {
  const losses: GameSummary['losses'] = [];
  for (const l of state.log) {
    if (l.event) {
      const base = l.event.kind === 'heat' ? 9 : l.event.kind === 'cold' ? 7 : l.event.kind === 'humid' ? 6 : 4;
      const lossPct = Math.max(1, Math.round(base * (1 - l.event.mitigation)));
      losses.push({
        week: l.week,
        kind: l.event.kind,
        title: l.event.title,
        detail:
          l.event.mitigation >= 0.6
            ? '대응은 했지만 실제 기록이 워낙 극단적이라 피해가 조금 남았어요.'
            : '대응이 약해서 꽃과 열매가 꽤 상했어요.',
        lossPct,
      });
    } else if (l.hotHours >= 15) {
      losses.push({
        week: l.week,
        kind: 'heat',
        title: '한낮 고온',
        detail: '30°C를 넘는 시간이 길어 꽃가루가 약해졌어요.',
        lossPct: Math.min(5, Math.round(l.hotHours / 8)),
      });
    }
    if (l.overWatered) {
      losses.push({
        week: l.week,
        kind: 'water',
        title: '물 과다',
        detail: '익을 무렵 물을 많이 줘서 열매가 터졌어요(열과).',
        lossPct: 3,
      });
    }
  }
  // 병해충 피해 (담당: 최준원, src/engine/pest.ts): 잎 피해·감염 포기·열매 썩음으로 덜 자란 만큼. 병해충마다 한 줄
  const pestSum = state.pest ? pestDamageSummary(state.pest) : undefined;
  for (const c of state.pest ? pestLossCauses(state.pest) : []) {
    if (c.lossPct < 1) continue;
    const name = RISK_NAME[c.id];
    const week = Math.ceil(c.firstDay / 7);
    const outbreak = state.pest?.outbreaks.includes(c.id);
    losses.push({
      week,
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

  // 병해충은 반올림 전 전체 값으로 합산 (목록에 안 나온 작은 피해도 포함)
  const pestHarvest = pestSum?.harvestLossPct ?? 0;
  const pestQuality = pestSum?.qualityLossPct ?? 0;
  const totalLoss = losses.filter((l) => l.kind !== 'pest').reduce((s, l) => s + l.lossPct, 0) + pestHarvest;
  const harvestPct = Math.max(30, Math.min(100, Math.round(100 - totalLoss - (100 - state.vitality) / 5)));
  const qualityPct = Math.max(30, Math.min(100, Math.round(state.fruitSet * 100 - pestQuality)));
  const crisisTotal = state.log.filter((l) => l.event).length;
  const crisisHandled = state.log.filter((l) => l.event && l.event.mitigation >= 0.5).length;

  const score = harvestPct * 0.5 + qualityPct * 0.3 + (crisisTotal ? (crisisHandled / crisisTotal) * 20 : 20);
  const grade: GameSummary['grade'] =
    score >= 92 ? 'S' : score >= 86 ? 'A+' : score >= 80 ? 'A' : score >= 72 ? 'B+' : score >= 62 ? 'B' : 'C';

  return {
    grade,
    harvestPct,
    qualityPct,
    budgetLeft: state.budget,
    budgetUsed: START_BUDGET - state.budget,
    crisisHandled,
    crisisTotal,
    losses: losses.slice(0, 5),
    lessons: state.dex,
  };
}
