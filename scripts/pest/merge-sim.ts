// 생육·병해충 합치기 전 비교 시험 (임시 분석용, 박서우 12-03)
// 실행: node --import ./scripts/pest/reg.mjs scripts/pest/merge-sim.ts
// 같은 판을 생육 로직과 병해충 로직으로 나란히 돌려, 지금 그대로 합치면 숫자가 어떻게 되는지 본다.
import { readFileSync } from 'node:fs';
import { adjustEnvironment, basicCareCards, suggestCards } from '../../src/engine/actions';
import { recommendedChoice } from '../../src/engine/grade';
import { createGrowth, growWeek, growthResult } from '../../src/engine/growth';
import { assessPests, createPestState, pestDamageSummary, pestLossCauses, RISK_NAME } from '../../src/engine/pest';
import type { CardId, EventChoice, GameSettings, WeekData } from '../../src/engine/types';

type Plan = { name: string; pick: (w: WeekData, pestDanger: boolean) => { cards: CardId[]; choice?: EventChoice } };

const PLANS: Plan[] = [
  { name: '기본 관리', pick: (w) => ({ cards: basicCareCards(w.week) }) },
  { name: '기본 + 매주 보온 커튼', pick: (w) => ({ cards: [...basicCareCards(w.week), 'curtain'] }) },
  { name: '기본 + 매주 환기', pick: (w) => ({ cards: [...basicCareCards(w.week), 'vent'] }) },
  {
    name: '모범 대응(생육 기준)',
    pick: (w) => {
      const choice = w.event ? recommendedChoice(w.event) : undefined;
      return { cards: suggestCards(w, choice), choice };
    },
  },
  {
    name: '모범 + 해충 위험이면 방제',
    pick: (w, pestDanger) => {
      const choice = w.event ? recommendedChoice(w.event) : undefined;
      const cards = suggestCards(w, choice);
      if (pestDanger) cards[cards.length - 1 >= 1 ? cards.length - 1 : 0] = 'pestControl';
      return { cards, choice };
    },
  },
];

const ENV_CARDS: CardId[] = ['vent', 'shade', 'curtain', 'lighting'];

function run(file: string, settings: GameSettings, plan: Plan, unified: boolean) {
  const weeks: WeekData[] = JSON.parse(readFileSync(file, 'utf8'));
  let growth = createGrowth(weeks, settings);
  let pest = createPestState(weeks[0].startDate);
  const weekly: { week: number; yieldSum: number; days: number }[] = [];
  for (const w of weeks.slice(0, growth.calendar.totalWeeks)) {
    const pestDanger = (['thrips', 'whitefly', 'spiderMite', 'aphid'] as const).some((p) => pest.risk[p] >= 70);
    const { cards, choice } = plan.pick(w, pestDanger);
    growth = growWeek(growth, w, cards, choice).growth;
    if (unified) {
      // 합친 모습: 생육과 같은 "내 온실" 환경(카드 + 위기 선택)을 넣고, 환경 카드는 병해충 쪽에서 다시 적용하지 않음
      const env = adjustEnvironment(w, cards, choice);
      pest = assessPests(pest, env.temp, env.humidity, {
        cards: cards.filter((c) => !ENV_CARDS.includes(c)),
        flowering: true,
        light: w.light,
      }).state;
    } else {
      // 지금 applyWeek 그대로: 실측 + 병해충 쪽 카드 효과, 위기 선택은 반영 안 됨
      pest = assessPests(pest, w.temp, w.humidity, { cards, flowering: true, light: w.light }).state;
    }
    weekly.push({ week: w.week, yieldSum: pest.damage.yieldSum, days: pest.damage.days });
  }
  const g = growthResult(growth);
  const p = pestDamageSummary(pest);
  // 피해가 언제 생겼나: 첫 착과(1화방 개화 + 7일) 전 / 후
  const firstFruitDay = growth.calendar.trusses[0].flowerDay + 7;
  let before = 0;
  let after = 0;
  let prevSum = 0;
  let prevDays = 0;
  for (const x of weekly) {
    const lost = x.days - prevDays - (x.yieldSum - prevSum);
    if (x.days <= firstFruitDay) before += lost;
    else after += lost;
    prevSum = x.yieldSum;
    prevDays = x.days;
  }
  const top = pestLossCauses(pest)
    .slice(0, 3)
    .map((c) => `${RISK_NAME[c.id]} ${c.lossPct.toFixed(1)}`)
    .join(', ');
  return { g, p, outbreaks: pest.outbreaks.map((id) => RISK_NAME[id]), top, beforeShare: before / Math.max(1e-9, before + after) };
}

const COMBOS: [string, GameSettings][] = [
  ['single_2025_spring', { greenhouse: 'single', season: 'spring', year: 2025 }],
  ['single_2025_autumn', { greenhouse: 'single', season: 'autumn', year: 2025 }],
  ['multi_2025_spring', { greenhouse: 'multi', season: 'spring', year: 2025 }],
  ['multi_2025_autumn', { greenhouse: 'multi', season: 'autumn', year: 2025 }],
];

for (const [key, settings] of COMBOS) {
  console.log(`\n=== ${key} ===`);
  for (const plan of PLANS) {
    for (const unified of [false, true]) {
      const r = run(`src/data/${key}.json`, settings, plan, unified);
      const combinedHarvest = r.g.harvestPct * (1 - r.p.harvestLossPct / 100);
      const combinedPremium = Math.max(0, r.g.premiumPct - r.p.qualityLossPct);
      console.log(
        `${plan.name.padEnd(16)} ${unified ? '[같은 환경]' : '[지금 그대로]'}  생육 ${r.g.harvestPct}%/${r.g.premiumPct}%` +
          `  병해충 수확 −${r.p.harvestLossPct.toFixed(1)}% 상품 −${r.p.qualityLossPct.toFixed(1)}%p` +
          `  → 곱하면 ${combinedHarvest.toFixed(0)}%/${combinedPremium.toFixed(0)}%` +
          `  착과 전 피해 ${(r.beforeShare * 100).toFixed(0)}%  발생: ${r.outbreaks.join('·') || '없음'}  큰 원인: ${r.top}`,
      );
    }
  }
}
