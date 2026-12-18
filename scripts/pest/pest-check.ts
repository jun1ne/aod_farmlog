// 실행: npm run test:pest  — 병해충 계산 단위 시험 (가짜 날씨)
// pest.ts 동작 확인 (node 타입 제거 실행)
import { assessPests, createPestState, dailyDSV, applyCardsToClimate, cleanHumidity, leafYieldLoss, pestAdvice, pestDamageSummary } from '../../src/engine/pest.ts';

let fail = 0;
const ok = (name: string, cond: boolean, extra = '') => {
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
  if (!cond) fail++;
};

// 가짜 2주: 낮 26°C/습도 65%, 밤 16°C/습도 95% (봄 하우스 느낌), 약간의 흔들림
function fakeDays(days: number, nightT = 16, nightH = 95, dayT = 26, dayH = 65) {
  const t: number[] = [], h: number[] = [];
  for (let i = 0; i < days * 48; i++) {
    const hr = (i % 48) / 2;
    const night = hr >= 18 || hr < 6;
    const wob = Math.sin(i * 0.7) * 0.5;
    t.push((night ? nightT : dayT) + wob);
    h.push((night ? nightH : dayH) + wob);
  }
  return { t, h };
}

// 1. 칸 묶음을 어떻게 잘라도 결과가 같다
{
  const { t, h } = fakeDays(14);
  const a = assessPests(createPestState(), t, h, { flowering: true }).state;
  let s = createPestState();
  for (let d = 0; d < 14; d++) s = assessPests(s, t.slice(d * 48, d * 48 + 48), h.slice(d * 48, d * 48 + 48), { flowering: true }).state;
  let s2 = createPestState();
  for (let k = 0; k < 2; k++) s2 = assessPests(s2, t.slice(k * 336, k * 336 + 336), h.slice(k * 336, k * 336 + 336), { flowering: true }).state;
  ok('1일씩 14번 = 한 번에 14일', JSON.stringify(a) === JSON.stringify(s));
  ok('1주씩 2번 = 한 번에 14일', JSON.stringify(a) === JSON.stringify(s2));
}

// 2. 잿빛곰팡이병: 밤 12시간 젖음·16°C → 하루 1회(12시간 중 10칸 단위 → 2회)
{
  const { t, h } = fakeDays(1);
  const r = assessPests(createPestState(), t, h).report;
  ok('16°C 밤 젖음 → 잿빛곰팡이병 감염', (r.infections.grayMold ?? 0) >= 1, JSON.stringify(r.infections));
  ok('같은 밤 → 잎마름역병 감염(10~25°C 6시간)', (r.infections.lateBlight ?? 0) >= 1);
  const hot = fakeDays(1, 29, 95);
  const r2 = assessPests(createPestState(), hot.t, hot.h).report;
  ok('29°C 밤 젖음 → 잿빛곰팡이병 없음', !r2.infections.grayMold, JSON.stringify(r2.infections));
}

// 3. 보온 커튼: 공기 습도는 그대로, 밤 젖음 판정만 97%로 (12-07 서우님 확인)
{
  const { t, h } = fakeDays(1, 16, 91);
  const base = assessPests(createPestState(), t, h).report.wetHours;
  const cur = assessPests(createPestState(), t, h, { cards: ['curtain'] }).report.wetHours;
  ok('커튼이 젖은 시간을 줄임', cur < base, `${base}h → ${cur}h`);
  const adj = applyCardsToClimate([16], [91], 0, ['curtain']);
  ok('커튼: 밤 16°C → 18°C, 공기 습도 91% 그대로', adj.temp[0] === 18 && adj.humidity[0] === 91, `${adj.temp[0]}°C ${adj.humidity[0]}%`);
  const sat = fakeDays(1, 16, 98);
  const satBase = assessPests(createPestState(), sat.t, sat.h).report.wetHours;
  const satCur = assessPests(createPestState(), sat.t, sat.h, { cards: ['curtain'] }).report.wetHours;
  ok('습도 98% 밤은 커튼을 쳐도 젖음', satCur === satBase, `${satBase}h → ${satCur}h`);
}

// 4. DSV 표 (Madden 1978)
ok('DSV 21~25°C 13시간 → 3', dailyDSV(13, 23) === 3);
ok('DSV 18~20°C 3시간 → 0', dailyDSV(3, 19) === 0);
ok('DSV 13~17°C 25시간 → 3(최대)', dailyDSV(25, 15) === 3);
ok('DSV 26~29°C 23시간 → 4', dailyDSV(23, 27) === 4);
ok('DSV 30°C → 0(표 밖)', dailyDSV(20, 31) === 0);

// 5. 해충: 25°C 고정이면 꽃노랑총채벌레 194/(25-9.5) ≈ 12.5일에 1세대 (습도 60%)
{
  const t = Array(48 * 13).fill(25), h = Array(48 * 13).fill(60);
  const r = assessPests(createPestState(), t, h).state;
  ok('총채벌레 25°C 13일 → 1세대', r.generations.thrips === 1, JSON.stringify(r.generations));
  const wet = assessPests(createPestState(), t, Array(48 * 13).fill(95)).state;
  ok('습도 95%면 총채벌레·응애 발육 안 셈', wet.generations.thrips === 0 && wet.generations.spiderMite === 0);
}

// 6. 센서 빈 칸은 연속 시간을 끊는다
{
  const t = Array(18).fill(16), h = Array(18).fill(95);
  t[8] = null as unknown as number;
  const r = assessPests(createPestState(), t, h).report;
  ok('빈 칸 때문에 5시간 연속이 안 됨 → 감염 0', !r.infections.grayMold, JSON.stringify(r.infections));
}

// 8. 해충이 들어오는 철: 1월 시작이면 총채벌레 없음, 4월 시작이면 있음
{
  const t = Array(48 * 13).fill(25), h = Array(48 * 13).fill(60);
  const jan = assessPests(createPestState('2025-01-05'), t, h).state;
  ok('1월엔 총채벌레가 안 들어옴', jan.generations.thrips === 0 && !jan.arrived.thrips);
  const apr = assessPests(createPestState('2025-04-01'), t, h).state;
  ok('4월엔 총채벌레 1세대', apr.generations.thrips === 1 && !apr.arrived.whitefly, JSON.stringify(apr.arrived));
  const late = assessPests(createPestState('2025-02-20'), Array(48 * 25).fill(25), Array(48 * 25).fill(60)).state;
  ok('2월 말 시작 → 3월 1일부터 총채벌레 셈', late.arrived.thrips && late.generations.thrips === 1, JSON.stringify(late.generations));
}

// 9. 방제: 해충 점수 50 줄고 바이러스는 그대로
{
  const s = createPestState();
  s.risk.aphid = 80;
  s.risk.cmv = 30;
  const r = assessPests(s, [20], [60], { cards: ['pestControl'] }).state;
  ok('방제 → 진딧물 80→30, CMV 30 그대로', r.risk.aphid === 30 && r.risk.cmv === 30, `${r.risk.aphid}/${r.risk.cmv}`);
}

// 10. 겹무늬병 DSV: 마른 날 줄어듦, 상한 50
{
  const s = createPestState();
  s.dsvSum = 20;
  const dry = assessPests(s, Array(48).fill(22), Array(48).fill(60)).state;
  ok('마른 날 DSV 20→18', dry.dsvSum === 18, String(dry.dsvSum));
  let w = createPestState();
  for (let d = 0; d < 30; d++) w = assessPests(w, Array(48).fill(23), Array(48).fill(95)).state;
  ok('30일 내내 젖어도 DSV 상한 50', w.dsvSum === 50, String(w.dsvSum));
}

// 11. 습도 정제
ok('drop100: 100만 빈 칸', JSON.stringify(cleanHumidity([99, 100, null, 80], 'drop100')) === '[99,null,null,80]');

// 12. 잎 피해 곡선 (서울대 2004: 5%→13%, 20%→30%)
ok("잎 5% → 성장 −13%", Math.abs(leafYieldLoss(5) - 0.13) < 1e-9);
ok("잎 20% → 성장 −30%", Math.abs(leafYieldLoss(20) - 0.3) < 1e-9);
ok("잎 95% → 상한 90%", leafYieldLoss(95) === 0.9);

// 13. 잎곰팡이병 위험이 이어지면 잎 피해가 쌓이고 수확이 줄어듦, 피해 없으면 0
{
  const s = createPestState();
  s.risk.leafMold = 90;
  const r = assessPests(s, Array(48 * 7).fill(10), Array(48 * 7).fill(50)).state;
  const d = pestDamageSummary(r);
  ok("잎곰팡이병 90점(하루 −5, 4일 뒤 주의) 7일 → 잎 피해 약 4%", d.leafPct > 3.5 && d.leafPct < 5, d.leafPct.toFixed(2));
  ok("그만큼 수확 감소", d.harvestLossPct > 3, d.harvestLossPct.toFixed(2));
  const clean = pestDamageSummary(assessPests(createPestState(), Array(48).fill(10), Array(48).fill(50)).state);
  ok("병해충 없으면 피해 0", clean.harvestLossPct === 0 && clean.leafPct === 0);
}

// 14. 흐린 날(광량이 최근 맑은 날의 절반 미만)에는 잎마름역병 감염을 한 번 더 셈
{
  // 밤마다 젖음 + 15°C 10시간(00~05시·19~24시 → 감염 2회/일), 낮은 25°C·60%
  const day = (n: number) => {
    const t: number[] = [], h: number[] = [];
    for (let d = 0; d < n; d++)
      for (let k = 0; k < 48; k++) {
        const night = k < 10 || k >= 38;
        t.push(night ? 15 : 25);
        h.push(night ? 95 : 60);
      }
    return { t, h };
  };
  const sunny = (n: number) => Array.from({ length: 48 * n }, (_, k) => ((k % 48) >= 14 && (k % 48) < 34 ? 100 : 0));
  const { t, h } = day(10);
  const allSunny = sunny(10);
  const lastCloudy = [...sunny(9), ...sunny(1).map((v) => v * 0.3)];
  const a = assessPests(createPestState(), t, h, { light: allSunny });
  const b = assessPests(createPestState(), t, h, { light: lastCloudy });
  const c = assessPests(createPestState(), t, h);
  ok('맑은 날만 → 흐린 날 0', a.report.cloudyDays === 0, a.report.cloudyDays);
  ok('마지막 날 광량 30% → 흐린 날 1', b.report.cloudyDays === 1, b.report.cloudyDays);
  ok('흐린 날 잎마름역병 감염 더함', (b.report.infections.lateBlight ?? 0) > (a.report.infections.lateBlight ?? 0),
    `${a.report.infections.lateBlight} → ${b.report.infections.lateBlight}`);
  ok('광량 없으면 판정 안 함 (맑은 날과 같음)', c.report.infections.lateBlight === a.report.infections.lateBlight);
  const early = assessPests(createPestState(), day(3).t, day(3).h, { light: sunny(3).map((v) => v * 0.1) });
  ok('최근 날 7일 미만이면 판정 안 함', early.report.cloudyDays === 0);
}

// 15. 박 농부 조언: 주의 = 관찰만(이름 없음), 위험 = 이름 + 원인, 발생 뒤 = 원리, 바이러스는 다른 게 없을 때만
{
  const s = createPestState();
  ok('위험한 것이 없으면 조언 없음', pestAdvice(s) === null);
  s.risk.cmv = 100;
  s.risk.lateBlight = 50;
  const see = pestAdvice(s) ?? '';
  ok('주의: 바이러스보다 잎마름역병, 병 이름 없이 관찰만', see.includes('얼룩') && !see.includes('잎마름역병'), see.slice(0, 30));
  s.risk.lateBlight = 80;
  const cause = pestAdvice(s) ?? '';
  ok('위험: 병 이름 + 원인', cause.startsWith('잎마름역병 같아요!'), cause.slice(0, 30));
  s.outbreaks.push('lateBlight');
  ok('발생 뒤: 원리', (pestAdvice(s) ?? '').includes('번졌어요'));
  s.risk.lateBlight = 0;
  ok('다른 게 없으면 바이러스 조언', (pestAdvice(s) ?? '').includes('진딧물'));
}

// 16. 바이러스 A안: 원인을 끊으면 번질 위험이 줄고, 이미 병든 포기는 그대로
{
  const dry = { t: Array(48 * 7).fill(22), h: Array(48 * 7).fill(60) };
  const s = createPestState();
  s.risk.mosaic = 60;
  s.damage.plantBy.mosaic = 4;
  const kept = assessPests(s, dry.t, dry.h, { cards: ['prune'] }).state;
  ok('곁순 따기를 계속하면 모자이크병 점수 줄지 않음', kept.risk.mosaic >= 60, kept.risk.mosaic);
  const rest = assessPests(s, dry.t, dry.h).state;
  ok('곁순 따기를 쉬면 모자이크병 점수가 줄어듦', rest.risk.mosaic < 60, rest.risk.mosaic);
  ok('이미 병든 포기는 그대로(줄지 않음)', (rest.damage.plantBy.mosaic ?? 0) >= 4, rest.damage.plantBy.mosaic);
  const v = createPestState();
  v.risk.cmv = 60;
  v.risk.aphid = 90;
  ok('진딧물이 "위험"이면 CMV 점수 줄지 않음', assessPests(v, dry.t, dry.h).state.risk.cmv >= 60);
  v.risk.aphid = 20;
  ok('진딧물을 줄이면 CMV 점수가 줄어듦', assessPests(v, dry.t, dry.h).state.risk.cmv < 60);
}

// 6-2. 생육 달력: 열매 썩음은 열매가 달린 기간에만, 환경 카드는 envAdjusted면 다시 적용하지 않음 (12-07)
{
  const { t, h } = fakeDays(28, 16, 95);
  const cal = (fromFlower: number, lastHarvest: number | null) => ({
    plantDate: '2025-03-16',
    trusses: [
      { no: 1, flowerDay: 0, flowerDate: '', harvestDay: 40, harvestDate: '' },
      { no: 2, flowerDay: fromFlower, flowerDate: '', harvestDay: lastHarvest, harvestDate: '' },
    ],
    toppingDate: null,
    firstHarvestDate: null,
    harvestEndDate: '',
    totalWeeks: 4,
    endedByCap: false,
  });
  const withCal = createPestState('2025-03-16', cal(10, 60));
  ok('달력 → 열매 7일부터·꽃 17일까지', withCal.crop?.fruitFromDay === 7 && withCal.crop?.flowerToDay === 17 && withCal.crop?.fruitToDay === 60, JSON.stringify(withCal.crop));
  const early = assessPests(withCal, t, h, { flowering: true }).state;
  const late = assessPests(createPestState('2025-03-16'), t, h, { flowering: true }).state;
  const rot = (s: typeof early) => Object.values(s.damage.lossBy).reduce((a, b) => a + (b ?? 0), 0);
  ok('열매가 일찍 달리면(7일) 고정 14일보다 썩음 피해가 큼', rot(early) > rot(late), `${rot(early).toFixed(2)} > ${rot(late).toFixed(2)}`);
  const ended = assessPests(createPestState('2025-03-16', cal(10, 5)), t, h, { flowering: true }).state;
  ok('마지막 수확 뒤에는 썩음 없음', rot(ended) <= rot(early), `${rot(ended).toFixed(2)} ≤ ${rot(early).toFixed(2)}`);
  const n = createPestState();
  const a = assessPests(n, t, h, { cards: ['vent', 'shade'], envAdjusted: true }).state;
  const b = assessPests(n, t, h, {}).state;
  ok('envAdjusted면 환기·차광을 다시 적용하지 않음 (= 카드 없이 같은 값)', JSON.stringify(a.risk) === JSON.stringify(b.risk));
  const night = fakeDays(1, 16, 92);
  const wetNo = assessPests(createPestState(), night.t, night.h, { envAdjusted: true }).report.wetHours;
  const wetCur = assessPests(createPestState(), night.t, night.h, { cards: ['curtain'], envAdjusted: true }).report.wetHours;
  ok('envAdjusted여도 커튼 결로 판정은 들어감', wetCur < wetNo, `${wetNo}h → ${wetCur}h`);
}

// 6-3. 병 방제(살균제) 카드 (12-07)
{
  const dry = { t: Array(48 * 7).fill(22), h: Array(48 * 7).fill(60) };
  const s = createPestState();
  s.risk.lateBlight = 80;
  s.risk.bacterialWilt = 80;
  s.dsvSum = 40;
  const a = assessPests(s, dry.t, dry.h, { cards: ['fungicide'] }).state;
  ok('병 방제 → 역병 점수 줄어듦', a.risk.lateBlight < 40, a.risk.lateBlight);
  ok('병 방제 → 겹무늬병 DSV 줄어듦', a.dsvSum < 40, a.dsvSum.toFixed(1));
  ok('병 방제는 세균병(풋마름병)에 안 들음', a.risk.bacterialWilt >= 80 - 5 * 7 - 1, a.risk.bacterialWilt);
  // 젖은 주: 방제한 주는 감염 점수가 덜 쌓임
  const { t, h } = fakeDays(7, 16, 95);
  const sprayed = assessPests(createPestState(), t, h, { cards: ['fungicide'] }).state.risk.grayMold;
  const plain = assessPests(createPestState(), t, h).state.risk.grayMold;
  ok('방제한 주는 잿빛곰팡이병 점수가 덜 쌓임', sprayed < plain, `${sprayed} < ${plain}`);
  // 3주 넘게 이어 쓰면 효과 절반
  let r = createPestState();
  for (let i = 0; i < 3; i++) {
    r.risk.lateBlight = 80;
    r = assessPests(r, dry.t, dry.h, { cards: ['fungicide'] }).state;
  }
  const third = r.risk.lateBlight;
  ok('3주 연속이면 덜 들음(약제 저항성)', third > a.risk.lateBlight, `${third} > ${a.risk.lateBlight}`);
}

// 15. 12-08: 잎마름역병은 젖은 밤 하나에 1번, 아랫잎 따기는 병든 잎을 걷어 냄, 방제한 주는 잎 피해가 덜 번짐
{
  // 밤 12시간 내내 젖음 → 6시간째 1번만 (전에는 4시간마다 거듭 셌음)
  const { t, h } = fakeDays(3);
  const r = assessPests(createPestState(), t, h).report;
  ok('젖은 구간 4번(첫날 새벽 6시간 + 밤 2번 + 마지막 저녁 6시간) → 잎마름역병 감염 4번 (전 규칙이면 9번)', (r.infections.lateBlight ?? 0) === 4, r.infections.lateBlight);
  // 5시간만 젖은 밤 → 감염 없음
  const short = fakeDays(1);
  for (let i = 0; i < 48; i++) {
    const hr = (i % 48) / 2;
    if (!(hr >= 0 && hr < 5)) short.h[i] = 60;
  }
  const r2 = assessPests(createPestState(), short.t, short.h).report;
  ok('5시간 젖음 → 잎마름역병 없음', !r2.infections.lateBlight, JSON.stringify(r2.infections));
  // 아랫잎 따기
  const dry = fakeDays(7, 16, 60, 24, 55);
  const s = createPestState();
  s.damage.leafBy.lateBlight = 40;
  const pruned = assessPests(s, dry.t, dry.h, { cards: ['prune'] }).state.damage.leafBy.lateBlight ?? 0;
  const kept = assessPests(s, dry.t, dry.h).state.damage.leafBy.lateBlight ?? 0;
  ok('아랫잎 따기 → 병든 잎 비율 줄어듦', pruned < kept * 0.8, `${pruned.toFixed(1)} < ${kept.toFixed(1)}`);
  // 방제한 주는 위험 단계여도 잎 피해가 덜 늘어남
  const wet = fakeDays(7, 16, 95);
  const a = createPestState();
  a.risk.lateBlight = 100;
  const sprayed = assessPests(a, wet.t, wet.h, { cards: ['fungicide'] }).state.damage.leafBy.lateBlight ?? 0;
  const plain = assessPests(a, wet.t, wet.h).state.damage.leafBy.lateBlight ?? 0;
  ok('방제한 주 → 잎마름역병 잎 피해 덜 늘어남', sprayed < plain, `${sprayed.toFixed(1)} < ${plain.toFixed(1)}`);
}

// 16. 12-17: 풋마름병·뿌리역병은 흙이 실제로 과습한 주만 (생육의 흙 수분 soilWetDays)
{
  const hot = fakeDays(7, 26, 70, 30, 60); // 하루 평균 28°C 안팎
  const wilt = (opts: Parameters<typeof assessPests>[3]) => assessPests(createPestState(), hot.t, hot.h, opts).report.infections.bacterialWilt ?? 0;
  ok('더운 주 + 물 줌 + 흙 안 젖음 → 풋마름병 없음', wilt({ cards: ['water'], soilWetDays: 0 }) === 0);
  ok('더운 주 + 흙 과습(4일) → 풋마름병', wilt({ cards: ['water'], soilWetDays: 4 }) >= 1, String(wilt({ cards: ['water'], soilWetDays: 4 })));
  const s = createPestState();
  s.waterStreak = 1;
  ok('soilWetDays 없으면 예전처럼 물 더 주기 2주 연속 → 풋마름병', (assessPests(s, hot.t, hot.h, { cards: ['water'] }).report.infections.bacterialWilt ?? 0) >= 1);
  ok('흙 과습 → 뿌리역병', (assessPests(createPestState(), hot.t, hot.h, { soilWetDays: 5 }).report.infections.rootRot ?? 0) >= 1);
}

// 7. 2주 봄 시나리오 요약
{
  const { t, h } = fakeDays(14);
  const { report } = assessPests(createPestState(), t, h, { flowering: true });
  console.log('2주 요약 top:', JSON.stringify(report.top), 'outbreaks:', report.newOutbreaks.join(','));
}

console.log(fail ? `\n${fail}개 실패` : '\n모두 통과');
