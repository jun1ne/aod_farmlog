import { START_BUDGET } from './cards';
import { PEST_DAMAGE, RISK_NAME, type RiskId } from './pest';
import type { GameState, GameSummary } from './types';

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
  // 병해충 피해 (담당: 최준원, 피해 크기 표는 pest.ts PEST_DAMAGE): 그 주 가장 큰 병해충 기준으로 병해충마다 한 줄로 묶음
  const pestLines = new Map<RiskId, { week: number; total: number; outbreak: boolean }>();
  for (const l of state.log) {
    const p = l.pest;
    if (!p?.worst || p.harvestLoss <= 0) continue;
    const prev = pestLines.get(p.worst) ?? { week: l.week, total: 0, outbreak: false };
    prev.total += p.harvestLoss;
    prev.outbreak ||= p.outbreaks.includes(p.worst);
    pestLines.set(p.worst, prev);
  }
  for (const [id, v] of pestLines) {
    if (v.total < 1) continue;
    const tier = PEST_DAMAGE[id].tier;
    losses.push({
      week: v.week,
      kind: 'pest',
      title: v.outbreak ? `${RISK_NAME[id]} 발생` : RISK_NAME[id],
      detail:
        tier === 'heavy'
          ? '포기 전체가 상하거나 고칠 수 없는 병해충이에요. 미리 막는 게 가장 중요해요.'
          : tier === 'medium'
            ? '열매나 줄기가 상해서 거둘 양이 줄었어요.'
            : '주로 잎이 상해서 열매로 갈 힘이 조금 줄었어요.',
      lossPct: Math.round(v.total),
    });
  }
  losses.sort((a, b) => b.lossPct - a.lossPct);

  // 병해충은 반올림 전 값으로 합산 (목록에 안 나온 작은 피해도 포함)
  const pestHarvest = state.log.reduce((s, l) => s + (l.pest?.harvestLoss ?? 0), 0);
  const pestQuality = state.log.reduce((s, l) => s + (l.pest?.qualityLoss ?? 0), 0);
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
