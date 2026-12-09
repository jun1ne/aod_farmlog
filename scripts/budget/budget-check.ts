// 예산 계산 확인: npm run check:budget
// 4조합을 "기본 관리"(물·곁순 번갈아, 위기 대응 없음)와 "많이 쓰는 관리"로 돌려 매출·비용·순이익을 봄
import { readFileSync } from 'node:fs';
import { basicCareCards } from '../../src/engine/actions';
import { budgetReport, heatingCost, won, REAL_PROFIT_RATE, BASE_PER_CROP, LIGHTING_WEEKLY, installShare } from '../../src/engine/budget';
import { computeCalendar, createGrowth, growWeek, growthResult } from '../../src/engine/growth';
import type { CardId, GameSettings, GameState, WeekData } from '../../src/engine/types';

const COMBOS: [string, string, GameSettings][] = [
  ['단동 봄', 'single_2025_spring', { greenhouse: 'single', season: 'spring', year: 2025 }],
  ['단동 가을', 'single_2025_autumn', { greenhouse: 'single', season: 'autumn', year: 2025 }],
  ['연동 봄', 'multi_2025_spring', { greenhouse: 'multi', season: 'spring', year: 2025 }],
  ['연동 가을', 'multi_2025_autumn', { greenhouse: 'multi', season: 'autumn', year: 2025 }],
];
const load = (f: string): WeekData[] => JSON.parse(readFileSync(`src/data/${f}.json`, 'utf8'));

console.log(`기본 경영비 ${won(BASE_PER_CROP)}/작기 · 보광 전기료 ${won(LIGHTING_WEEKLY)}/주 · 커튼 설치 몫 ${won(installShare('curtain'))}`);
for (const [name, file, settings] of COMBOS) {
  const weeks = load(file);
  const n = computeCalendar(weeks, settings).totalWeeks;
  const W = weeks.slice(0, n);
  const heat = W.map((w) => heatingCost(w, false));
  console.log(`\n## ${name} (${n}주, ${W[0].startDate}~) 난방하면 주별 등유 L: ${heat.map((h) => h.liters).join(' ')}`);
  for (const plan of ['기본', '많이 씀'] as const) {
    let g = createGrowth(weeks, settings);
    const log: GameState['log'] = [];
    for (const w of W) {
      const cards: CardId[] = plan === '기본' ? basicCareCards(w.week) : [...basicCareCards(w.week), 'curtain', 'fungicide'];
      const choice = w.event ? { id: plan === '기본' ? 'wait' : w.event.kind === 'cold' ? 'heat' : w.event.kind === 'heat' ? 'fog' : 'lighting' } : undefined;
      g = growWeek(g, w, cards, undefined).growth;
      log.push({ week: w.week, cards, event: w.event && choice ? { id: w.event.id, kind: w.event.kind, title: w.event.title, choiceId: choice.id, mitigation: 0 } : undefined } as GameState['log'][number]);
    }
    const r = growthResult(g);
    const rep = budgetReport({ log } as GameState, W, settings, { harvestPct: r.harvestPct, qualityPct: 80 });
    console.log(`- ${plan}: 수확률 ${r.harvestPct}% → ${rep.harvestKg.toLocaleString()}kg · 매출 ${won(rep.revenue)} − 비용 ${won(rep.cost)} = 순이익 ${won(rep.profit)} (소득률 ${rep.profitRate}%, 실제 ${REAL_PROFIT_RATE}%)`);
    if (process.argv.includes('--items')) for (const i of rep.items) console.log(`    ${i.group} | ${i.label} | ${i.detail} | ${won(i.amount)}`);
  }
}
