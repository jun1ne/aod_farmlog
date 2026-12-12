// 실행: node --import ./scripts/pest/reg.mjs scripts/pest/game-sim.ts  — 임시 주 JSON으로 전체 판(등급·수확·원인)
// 임시 실데이터로 전체 판 시뮬레이션: 등급·수확·병해충 피해 (node --import ./reg.mjs game-sim.ts)
import { readFileSync } from 'node:fs';
const E = new URL('../../src/engine/', import.meta.url).href;
const { applyWeek, createInitialState } = await import(E + 'apply-week.ts');
const { summarize } = await import(E + 'summary.ts');
const { pestDamageSummary } = await import(E + 'pest.ts');
const D = new URL('../../src/data/', import.meta.url);
const plans: [string, (w: number) => string[]][] = [
  ['카드 없음', () => []],
  ['환기+커튼', () => ['vent', 'curtain']],
  ['환기+커튼+방제3주', (w) => ['vent', 'curtain', ...(w % 3 === 2 ? ['pestControl'] : [])]],
  ['커튼+방제 매주', () => ['curtain', 'pestControl']],
];
for (const f of ['multi_2025_spring', 'multi_2025_autumn', 'single_2025_spring', 'single_2025_autumn']) {
  const weeks = JSON.parse(readFileSync(new URL(f + '.json', D), 'utf8'));
  console.log('\n### ' + f);
  for (const [name, p] of plans) {
    const [greenhouse, year, season] = f.split('_');
    const settings = { greenhouse, year: Number(year), season } as never;
    let st = createInitialState(weeks, settings);
    const played = weeks.slice(0, st.growth.calendar.totalWeeks);
    played.forEach((w: any, i: number) => (st = applyWeek(st, w, p(i) as never)));
    const s = summarize(st);
    const d = pestDamageSummary(st.pest);
    const leafPeak = Math.max(...st.log.map((l: any) => l.pest?.leafPct ?? 0));
    console.log(
      `${name}: ${s.grade} 수확 ${s.harvestPct}% 상품 ${s.qualityPct}% | 병해충 수확 −${d.harvestLossPct.toFixed(1)}% 상품 −${d.qualityLossPct.toFixed(1)} 잎최대 ${leafPeak.toFixed(0)}% 포기 ${d.plantPct.toFixed(0)}% | ${s.losses.map((l: any) => `${l.week}주 ${l.title} −${l.lossPct} (${l.detail})`).join(' / ') || '원인 없음'}`,
    );
  }
}
