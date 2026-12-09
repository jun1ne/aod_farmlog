// 생육·병해충 합치기 비교 시험 (분석용, 박서우 12-03 → 12-09 지금 앱 방식으로 다시 씀)
// 실행: node --import ./scripts/pest/reg.mjs scripts/pest/merge-sim.ts
// 같은 판을 생육 로직과 병해충 로직으로 나란히 돌려, 둘을 곱하면 숫자가 어떻게 되는지 본다.
// 병해충은 지금 applyWeek와 똑같이 부른다: adjustEnvironment(카드 + 위기 선택) 결과 + envAdjusted + 생육 달력(computeCalendar)
import { readFileSync } from 'node:fs';
import { adjustEnvironment, basicCareCards, suggestCards } from '../../src/engine/actions';
import { recommendedChoice } from '../../src/engine/grade';
import { computeCalendar, createGrowth, growWeek, growthResult } from '../../src/engine/growth';
import { assessPests, createPestState, maxPestRisk, pestDamageSummary, pestLossCauses, RISK_NAME, type PestState } from '../../src/engine/pest';
import type { CardId, EventChoice, GameSettings, WeekData } from '../../src/engine/types';

type Pick = { cards: CardId[]; choice?: EventChoice };
type Plan = { name: string; pick: (w: WeekData, pest: PestState) => Pick };

const PEST_IDS = ['thrips', 'whitefly', 'spiderMite', 'aphid'] as const;
const FUNGI_IDS = ['grayMold', 'lateBlight', 'leafMold', 'earlyBlight', 'powderyMildew', 'whiteMold'] as const;
const good = (w: WeekData): Pick => {
  const choice = w.event ? recommendedChoice(w.event) : undefined;
  return { cards: suggestCards(w, choice), choice };
};
/** 마지막 칸(날씨 대응 칸)을 바꾸거나, 칸이 남으면 더함 */
const putLast = (cards: CardId[], c: CardId, slots: number) =>
  cards.includes(c) ? cards : cards.length < slots ? [...cards, c] : [...cards.slice(0, -1), c];

const PLANS: Plan[] = [
  { name: '기본 관리', pick: (w) => ({ cards: basicCareCards(w.week) }) },
  { name: '기본 + 매주 보온 커튼', pick: (w) => ({ cards: [...basicCareCards(w.week), 'curtain'] }) },
  { name: '기본 + 매주 환기', pick: (w) => ({ cards: [...basicCareCards(w.week), 'vent'] }) },
  { name: '기본 + 매주 병 방제', pick: (w) => ({ cards: [...basicCareCards(w.week), 'fungicide'] }) },
  { name: '모범 대응(생육 기준)', pick: good },
  {
    name: '모범 + 병해충 신호',
    // 병해충 위험이 "위험"(70)이면 날씨 칸 대신 방제: 해충이면 해충 방제, 곰팡이·역병이면 병 방제
    pick: (w, p) => {
      const g = good(w);
      const slots = w.event ? 3 : 2;
      if (PEST_IDS.some((id) => p.risk[id] >= 70)) g.cards = putLast(g.cards, 'pestControl', slots);
      else if (FUNGI_IDS.some((id) => p.risk[id] >= 70)) g.cards = putLast(g.cards, 'fungicide', slots);
      return g;
    },
  },
];

function run(weeks: WeekData[], settings: GameSettings, plan: Plan) {
  let growth = createGrowth(weeks, settings);
  let pest = createPestState(weeks[0].startDate, computeCalendar(weeks, settings));
  let peakRisk = 0;
  for (const w of weeks.slice(0, growth.calendar.totalWeeks)) {
    const { cards, choice } = plan.pick(w, pest);
    growth = growWeek(growth, w, cards, choice).growth;
    const env = adjustEnvironment(w, cards, choice);
    pest = assessPests(pest, env.temp, env.humidity, { cards, light: w.light, envAdjusted: true }).state;
    peakRisk = Math.max(peakRisk, maxPestRisk(pest));
  }
  const g = growthResult(growth);
  const p = pestDamageSummary(pest);
  // 병해충 피해가 수확기 밖(첫 수확 전·수확 끝난 뒤 포함 전체 날 평균)인지 보려고 작기 날 수도 남김
  const top = pestLossCauses(pest)
    .slice(0, 3)
    .map((c) => `${RISK_NAME[c.id]} ${c.lossPct.toFixed(1)}`)
    .join(', ');
  const harvest = g.harvestPct * (1 - p.harvestLossPct / 100);
  const premium = Math.max(0, g.premiumPct - p.qualityLossPct);
  return { g, p, harvest, premium, score: harvest * 0.7 + premium * 0.3, top, outbreaks: pest.outbreaks.map((id) => RISK_NAME[id]) };
}

const COMBOS: [string, GameSettings][] = [
  ['single_2025_spring', { greenhouse: 'single', season: 'spring', year: 2025 }],
  ['single_2025_autumn', { greenhouse: 'single', season: 'autumn', year: 2025 }],
  ['multi_2025_spring', { greenhouse: 'multi', season: 'spring', year: 2025 }],
  ['multi_2025_autumn', { greenhouse: 'multi', season: 'autumn', year: 2025 }],
];

for (const [key, settings] of COMBOS) {
  const weeks: WeekData[] = JSON.parse(readFileSync(`src/data/${key}.json`, 'utf8'));
  console.log(`\n=== ${key} ===`);
  for (const plan of PLANS) {
    const r = run(weeks, settings, plan);
    console.log(
      `${plan.name.padEnd(14)}  생육 ${r.g.harvestPct}%/${r.g.premiumPct}%` +
        `  병해충 수확 −${r.p.harvestLossPct.toFixed(1)}% 상품 −${r.p.qualityLossPct.toFixed(1)}%p` +
        `  → 합친 ${r.harvest.toFixed(0)}%/${r.premium.toFixed(0)}% 점수 ${r.score.toFixed(1)}` +
        `  발생: ${r.outbreaks.join('·') || '없음'}  큰 원인: ${r.top || '-'}`,
    );
  }
}
