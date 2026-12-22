// 창업 시뮬레이터 지역 데이터 확인: npm run check:farm
// 지역(대표 농가 4곳) × 작형 × 연동·단동마다 한 판을 기본 설정값(밤 난방 13℃·천창 25℃·관수 보통·커튼 자동)으로 끝까지 돌려
// 주 데이터가 제대로 만들어지는지(칸 수·빈 칸), 작기 달력, 난방비, 수확률을 봄. 화면 없이 src/sim 함수를 그대로 씀
import { DEFAULT_PLAN, type FarmPlan } from '../../src/sim/farm-plan';
import { DEFAULT_SETPOINTS, setpointsFor, simulateWeek } from '../../src/sim/greenhouse';
import { farmOf, REGIONS } from '../../src/sim/regions';
import { newSeason, runWeek, seasonData, summarizeSeason, type WeekResult } from '../../src/sim/season';

const won = (v: number) => `${Math.round(v / 10_000).toLocaleString()}만`;

for (const r of REGIONS) {
  for (const [ci, c0] of farmOf(r.id).crops.entries()) {
    const s = { id: String(ci), name: c0.label, note: `${c0.plant.slice(5)} 정식 ~ ${c0.to.slice(5)}` };
    for (const structure of ['multi', 'single'] as const) {
      const plan: FarmPlan = { ...DEFAULT_PLAN, region: r.id, season: s.id, structure, heat: 'hp', curtain: 'pe1' };
      const sp = { ...setpointsFor(plan), ...DEFAULT_SETPOINTS };
      const data = seasonData(plan);
      const bad = data.weeks.filter((w) => w.temp.length !== 336 || w.temp.some((t) => t === null)).length;
      let core = newSeason(plan);
      const results: WeekResult[] = [];
      data.weeks.forEach((w, i) => {
        const my = simulateWeek(w, i, plan, sp, data.weather);
        const out = runWeek(plan, core, i, my, sp, null);
        core = out.core;
        results.push(out.result);
      });
      const sum = summarizeSeason(plan, core, results);
      const c = data.calendar;
      console.log(
        `${r.name} ${s.name}(${s.note}) ${structure === 'multi' ? '연동' : '단동'}: ` +
          `${data.weeks.length}주(${data.weeks[0].startDate}~), 빈 칸 있는 주 ${bad} | ` +
          `화방 개화 ${c.trusses.map((t) => t.flowerDate.slice(5)).join(' ')} · 수확 끝 ${c.harvestEndDate}${c.endedByCap ? '(기록 끝)' : ''} | ` +
          `수확률 ${sum.harvestPct}% 상품 ${sum.premiumPct}% · 수량 ${sum.kgPer10a.toLocaleString()}kg/10a(100%면 ${sum.potentialKgPer10a.toLocaleString()}) · 난방비 ${won(sum.heatWon)}원 · 매출 ${won(sum.revenueWon)}원`,
      );
    }
  }
}
