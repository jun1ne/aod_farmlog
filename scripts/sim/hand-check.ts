// 온실에 들어가 직접 한 일이 게임 결과를 바꾸는지 확인: npm run check:hand
// 지역·작기마다 같은 설정으로 (아무것도 안 함 / 매주 물 / 매주 잎·곁순) 세 판을 끝까지 돌려 견줌. 관수 적게·보통
import { DEFAULT_PLAN, type FarmPlan } from '../../src/sim/farm-plan';
import { setpointsFor, simulateWeek } from '../../src/sim/greenhouse';
import { insideView, NO_WORK, type HandWork } from '../../src/sim/hand-work';
import { farmOf, REGIONS } from '../../src/sim/regions';
import { newSeason, runWeek, seasonData, summarizeSeason, type WeekResult } from '../../src/sim/season';

let fail = 0;
const ok = (name: string, v: boolean) => { if (!v) { fail++; console.log('실패', name); } };
for (const r of REGIONS) for (const ci of farmOf(r.id).crops.keys()) for (const water of [0, 1]) {
  const plan: FarmPlan = { ...DEFAULT_PLAN, region: r.id, season: String(ci), heat: 'hp', curtain: 'pe1', equip: { ...DEFAULT_PLAN.equip, irr: true, vent: true } };
  const sp = { ...setpointsFor(plan), waterPerDay: water };
  const data = seasonData(plan);
  const play = (work?: HandWork) => {
    let core = newSeason(plan);
    const results: WeekResult[] = [], views: ReturnType<typeof insideView>[] = [];
    data.weeks.forEach((w, i) => {
      views.push(insideView(plan, core, i, sp));
      const out = runWeek(plan, core, i, simulateWeek(w, i, plan, sp, data.weather), sp, null, undefined, work);
      core = out.core; results.push(out.result);
    });
    return { core, results, views, sum: summarizeSeason(plan, core, results) };
  };
  const none = play(), empty = play(NO_WORK), wet = play({ ...NO_WORK, water: 1 }), cut = play({ ...NO_WORK, leaf: 1 });
  ok('빈 기록 = 안 들어간 판', JSON.stringify(none.core) === JSON.stringify(empty.core));
  ok('물 주기가 상태를 바꿈', JSON.stringify(none.core) !== JSON.stringify(wet.core));
  ok('잎 정리가 상태를 바꿈', JSON.stringify(none.core) !== JSON.stringify(cut.core));
  // 익은 화방은 딱 한 주에만 딸 수 있어야 함
  const ripe = none.views.flatMap((v) => v.trusses.filter((t) => t.state === 'ripe').map((t) => t.no));
  const due = none.core.growth.trusses.filter((t) => t.harvestDate && t.harvestDate <= none.results.at(-1)!.startDate).map((t) => t.no);
  ok(`익은 화방 한 번씩 (${ripe} / ${due})`, new Set(ripe).size === ripe.length && due.every((n) => ripe.includes(n)));
  // 곁순 따기 설정: 안 함이면 곁순이 쌓이고, 직접 따면 그 주는 딴 것으로 침
  const play2 = (pe: number, work?: HandWork) => { let core = newSeason(plan); const sp2 = { ...sp, pruneEvery: pe }; data.weeks.forEach((w, i) => { core = runWeek(plan, core, i, simulateWeek(w, i, plan, sp2, data.weather), sp2, null, undefined, work).core; }); return core; };
  // 기록(log)의 카드 순서는 달라도 되고, 계산 결과(생육·병해충·예산)가 같아야 함
  const same = (x: ReturnType<typeof play2>, y: ReturnType<typeof play2>) => JSON.stringify({ ...x.state, log: 0 }) === JSON.stringify({ ...y.state, log: 0 }) && JSON.stringify(x.growth) === JSON.stringify(y.growth);
  const never = play2(0), handOnly = play2(0, { ...NO_WORK, shoot: 1 });
  ok('곁순 안 함이면 곁순이 쌓임', never.growth.suckerWeeks === data.weeks.length);
  ok('직접 따면 딴 것으로 침', handOnly.growth.suckerWeeks === 0 && same(handOnly, play2(1)));
  const v = none.views.at(-1)!;
  ok('키는 자람', none.views[0].height < v.height);
  const p = (x: typeof none) => `${x.sum.harvestPct}%`;
  console.log(`곁순 안 함 ${summarizeSeason(plan, never, none.results).harvestPct}%(활력 ${Math.round(never.growth.vitality)}) · ${r.name} ${data.crop.label} 관수 ${['적게', '보통'][water]}: 수확률 안 함 ${p(none)} · 매주 물 ${p(wet)} · 매주 잎 ${p(cut)} | 병든 잎 최대 ${Math.max(...none.views.map((v) => v.sickPct)).toFixed(0)}% · 화방 최대 ${Math.max(...none.views.map((v) => v.trusses.length))} · 키 ${none.views[0].height.toFixed(2)}→${v.height.toFixed(2)} · 잎 피해 ${v.leafHarm.map((h) => h.name).join('/')} · 포기 ${v.plantHarm.map((h) => h.name).join('/') || '-'} · 해충 ${v.bugs.map((h) => h.name).join('/') || '-'} · 딸 수 있는 주 ${none.views.filter((v) => v.trusses.some((t) => t.state === 'ripe')).length}/${data.weeks.length}`);
  if (water && !ci) console.log('   예:', wet.results.slice(3, 6).map((x) => x.handWork?.join(' / ')).join(' || '), '\n      ', cut.results.slice(-6, -3).map((x) => x.handWork?.join(' / ')).join(' || '));
}
console.log(fail ? `실패 ${fail}` : '모두 통과');
process.exit(fail ? 1 : 0);
