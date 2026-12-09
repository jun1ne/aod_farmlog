// 실행: node --import ./scripts/pest/reg.mjs scripts/pest/advice-sim.ts — 임시 주 JSON으로 매주 박 농부 말 확인 (카드 없음)
import { readFileSync } from 'node:fs';
const E = '../../src/engine/';
const { applyWeek, createInitialState } = await import(E + 'apply-week.ts');
const { pestAdvice } = await import(E + 'pest.ts');
const { getAdvice } = await import(E + 'advice.ts');
const D = new URL('../../src/data/', import.meta.url);
for (const f of ['multi_2025_spring', 'multi_2025_autumn', 'single_2025_spring', 'single_2025_autumn']) {
  const weeks = JSON.parse(readFileSync(new URL(f + '.json', D), 'utf8'));
  const [greenhouse, year, season] = f.split('_');
  let st = createInitialState(weeks, { greenhouse, year: Number(year), season } as never);
  console.log(`\n### ${f}`);
  weeks.forEach((w: any) => {
    const say = (st.pest && pestAdvice(st.pest)) ?? getAdvice(w);
    console.log(`${w.week}주 ${w.startDate}: ${say}`);
    st = applyWeek(st, w, [] as never);
  });
}
