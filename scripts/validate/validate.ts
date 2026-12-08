// 로직 검증용 게임 값 뽑기 (docs/코드설명/07_로직_검증_계획.txt ①②③)
// 실행: npm run validate  (= node --import ./scripts/pest/reg.mjs scripts/validate/validate.ts)
// 결과: 화면에 표(markdown) + docs/검증/결과_YYYYMMDD.md
// 게임 로직은 바꾸지 않고 엔진 함수(growWeek·assessPests·adjustEnvironment)를 그대로 부름
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { adjustEnvironment, basicCareCards } from '../../src/engine/actions';
import { ACTION_CARDS } from '../../src/engine/cards';
import { getChoices } from '../../src/engine/event-choices';
import { recommendedChoice } from '../../src/engine/grade';
import { computeCalendar, createGrowth, growWeek, growthResult, type GrowthState } from '../../src/engine/growth';
import { assessPests, createPestState, pestDamageSummary, pestLossCauses, RISK_NAME, type PestState, type RiskId } from '../../src/engine/pest';
import type { CardId, EventChoice, GameSettings, WeekData } from '../../src/engine/types';

// ───────── 조합·재식 주수 ─────────
const COMBOS: [string, string, GameSettings][] = [
  ['단동 봄', 'single_2025_spring', { greenhouse: 'single', season: 'spring', year: 2025 }],
  ['단동 가을', 'single_2025_autumn', { greenhouse: 'single', season: 'autumn', year: 2025 }],
  ['연동 봄', 'multi_2025_spring', { greenhouse: 'multi', season: 'spring', year: 2025 }],
  ['연동 가을', 'multi_2025_autumn', { greenhouse: 'multi', season: 'autumn', year: 2025 }],
];
/**
 * 10a당 재식 주수 — 농촌진흥청 농업기술길잡이 106 토마토(2020) (표 4-3) 작형 및 재배기간별 재식 거리 (PDF 73쪽, 본문 070쪽)
 * 반촉성 4화방까지 수확: 160(2조)×20cm, 3.3㎡당 16주 → 16 ÷ 3.3 × 1000 ≈ 4,848주/10a
 * 억제재배: 100×40cm, 3.3㎡당 8주 → ≈ 2,424주/10a
 */
const PLANTS_PER_10A = { spring: Math.round((16 / 3.3) * 1000), autumn: Math.round((8 / 3.3) * 1000) };

// ───────── 한 판 돌리기 ─────────
type St = { g: GrowthState; p: PestState };
type Pick = { cards: CardId[]; choice?: EventChoice };
const NO_RESPONSE: EventChoice = { id: 'none', label: '대응 안 함', summary: '', labor: 0, cost: 0, mitigation: 0, effects: [], result: '' };

function load(file: string): WeekData[] {
  return JSON.parse(readFileSync(`src/data/${file}.json`, 'utf8'));
}
function start(weeks: WeekData[], settings: GameSettings): St {
  return { g: createGrowth(weeks, settings), p: createPestState(weeks[0].startDate, computeCalendar(weeks, settings)) };
}
function step(s: St, w: WeekData, pick: Pick) {
  const env = adjustEnvironment(w, pick.cards, pick.choice);
  const g = growWeek(s.g, w, pick.cards, pick.choice).growth;
  const r = assessPests(s.p, env.temp, env.humidity, { cards: pick.cards, flowering: true, light: w.light, envAdjusted: true });
  return { st: { g, p: r.state }, newOutbreaks: r.report.newOutbreaks };
}
function finalPct(s: St) {
  return growthResult(s.g).harvestPct * (1 - pestDamageSummary(s.p).harvestLossPct / 100);
}

// ───────── 관리 방식 3가지 ─────────
const basicPick = (w: WeekData): Pick => ({ cards: basicCareCards(w.week), choice: w.event ? NO_RESPONSE : undefined });

/** 반대로: 추운 주엔 환기·차광, 더운 주엔 커튼, 위기엔 가장 약한 대응. 물·곁순은 안 함 */
function wrongPick(w: WeekData): Pick {
  const temps = w.temp.filter((t): t is number => t !== null);
  const max = Math.max(...temps);
  const min = Math.min(...temps);
  const cards: CardId[] = min < 12 ? ['vent', 'shade'] : max >= 30 ? ['curtain', 'shade'] : ['shade'];
  const choice = w.event ? getChoices(w.event).reduce((a, b) => (b.mitigation < a.mitigation ? b : a)) : undefined;
  return { cards, choice };
}

/** 최선: 주마다 카드 0~3장 조합을 다 시험, 남은 주는 "기본 + 커튼 + 병 방제(2주 쓰고 1주 쉼)"으로 굴려 최종 수확이 가장 큰 것 */
const ALL: CardId[] = ['vent', 'shade', 'water', 'prune', 'curtain', 'lighting', 'pestControl', 'fungicide'];
const SETS: CardId[][] = [[]];
for (let i = 0; i < ALL.length; i++) {
  SETS.push([ALL[i]]);
  for (let j = i + 1; j < ALL.length; j++) {
    SETS.push([ALL[i], ALL[j]]);
    for (let k = j + 1; k < ALL.length; k++) SETS.push([ALL[i], ALL[j], ALL[k]]);
  }
}
const rollPick = (w: WeekData): Pick => ({
  cards: [...basicCareCards(w.week), 'curtain', ...(w.week % 3 ? (['fungicide'] as CardId[]) : [])],
  choice: w.event ? recommendedChoice(w.event) : undefined,
});

// ───────── 내 판 (게임 결과 화면의 [검증 엑셀 열기] → 검증 도구가 --play 파일로 넘김) ─────────
type PlayFile = {
  playedAt: string;
  settings: GameSettings;
  log: { week: number; cards: CardId[]; choiceId?: string }[];
  screen: { harvestPct: number; qualityPct: number; grade: string };
};
const playArg = process.argv.indexOf('--play');
const PLAY: PlayFile | null = playArg > 0 ? JSON.parse(readFileSync(process.argv[playArg + 1], 'utf8')) : null;
/** 내 판에서 그 주에 고른 카드·위기 선택 그대로 */
function minePick(w: WeekData): Pick {
  const entry = PLAY?.log.find((l) => l.week === w.week);
  const choice = w.event ? (getChoices(w.event).find((c) => c.id === entry?.choiceId) ?? NO_RESPONSE) : undefined;
  return { cards: entry?.cards ?? [], choice };
}

type Run = { st: St; picks: Pick[]; weekly: { week: number; date: string; leafPct: number; plantPct: number }[]; outbreaks: { id: RiskId; week: number; date: string }[] };

function runPlan(weeks: WeekData[], settings: GameSettings, plan: 'basic' | 'best' | 'wrong' | 'mine'): Run {
  let st = start(weeks, settings);
  const W = weeks.slice(0, st.g.calendar.totalWeeks);
  const run: Run = { st, picks: [], weekly: [], outbreaks: [] };
  W.forEach((w, i) => {
    let pick: Pick;
    if (plan === 'basic') pick = basicPick(w);
    else if (plan === 'mine') pick = minePick(w);
    else if (plan === 'wrong') pick = wrongPick(w);
    else {
      const choice = w.event ? recommendedChoice(w.event) : undefined;
      let best: [number, Pick] | null = null;
      for (const cards of SETS) {
        const cand = { cards, choice };
        let r = step(st, w, cand).st;
        for (const w2 of W.slice(i + 1)) r = step(r, w2, rollPick(w2)).st;
        const v = finalPct(r);
        if (!best || v > best[0]) best = [v, cand];
      }
      pick = best![1];
    }
    const res = step(st, w, pick);
    st = res.st;
    run.picks.push(pick);
    const d = pestDamageSummary(st.p);
    run.weekly.push({ week: w.week, date: w.startDate, leafPct: d.leafPct, plantPct: d.plantPct });
    for (const id of res.newOutbreaks) run.outbreaks.push({ id, week: w.week, date: w.startDate });
  });
  run.st = st;
  return run;
}

// ───────── 출력 ─────────
/** 엑셀 만들기(make_xlsx.py)용 결과 — docs/검증/결과.json */
const J = {
  stamp: '',
  plants: PLANTS_PER_10A,
  yield: [] as { combo: string; season: string; plan: string; growthPct: number; pestLossPct: number; finalPct: number; kgPlant: number; kg10a: number; top: string; bestCards?: string }[],
  crisis: [] as { combo: string; week: number; title: string; kind: string; none: number; good: number; goodLabel: string; noEvent: number; fixedNone: number; fixedRec: number }[],
  paper: [] as { combo: string; delta: number; ctrl: number; cold: number; dark: number; coldChange: number; darkChange: number }[],
  mine: null as null | {
    combo: string;
    playedAt: string;
    screen: PlayFile['screen'];
    growthPct: number;
    pestLossPct: number;
    finalPct: number;
    kg10a: number;
    weeks: { week: number; date: string; cards: string; choice: string; leafPct: number; plantPct: number; outbreaks: string }[];
  },
  pest: [] as { combo: string; weekly: { week: number; date: string; leafPct: number; plantPct: number }[]; outbreaks: { name: string; week: number; date: string }[]; firstDays: { name: string; day: number; lossPct: number; peak: number; kind: string }[] }[],
};
const out: string[] = [];
const log = (s = '') => {
  out.push(s);
  console.log(s);
};
const f1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1);
const sgn = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '±') + f1(Math.abs(v));
const today = new Date();
const stamp = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
J.stamp = stamp;

log(`# 팜로그 로직 검증 — 게임 값 (${stamp})`);
log('');
log('만든 스크립트: `npm run validate` (scripts/validate/validate.ts). 데이터: 2025년 임시 주 데이터(src/data). 게임 로직은 바꾸지 않음.');
log('관리 방식: 기본 = 물·곁순 번갈아(위기 대응 없음) / 최선 = 주마다 카드 조합 전부 시험(탐색) / 반대로 = 추운 주 환기·차광, 더운 주 커튼, 위기엔 가장 약한 대응');
log('최종 수확률 = 생육 수확률 × (1 − 병해충 수확 감소)');

// ① 수확량
log('');
log('## ① 수확량');
log('');
log(`10a당 재식 주수: 봄(반촉성 4화방) ${PLANTS_PER_10A.spring.toLocaleString()}주, 가을(억제) ${PLANTS_PER_10A.autumn.toLocaleString()}주 — 농업기술길잡이 토마토 (표 4-3)`);
log('포기당 kg은 열매 200g·화방당 5개(게임 설정값)에서 나온 값이라 kg/10a는 크기 비교용(참고). 비율(%)이 주 비교값');
log('');
log('| 조합 | 관리 | 생육 수확률 | 병해충 감소 | 최종 수확률 | 포기당 kg | kg/10a | 큰 병해충 원인 |');
log('|---|---|---|---|---|---|---|---|');
const basicRuns: Record<string, Run> = {};
for (const [name, file, settings] of COMBOS) {
  const weeks = load(file);
  const isMine = PLAY && PLAY.settings.greenhouse === settings.greenhouse && PLAY.settings.season === settings.season;
  for (const plan of (isMine ? ['basic', 'best', 'wrong', 'mine'] : ['basic', 'best', 'wrong']) as ('basic' | 'best' | 'wrong' | 'mine')[]) {
    const r = runPlan(weeks, settings, plan);
    if (plan === 'basic') basicRuns[name] = r;
    const g = growthResult(r.st.g);
    const p = pestDamageSummary(r.st.p);
    const fin = finalPct(r.st);
    const kgPlant = g.yieldKg * (1 - p.harvestLossPct / 100);
    const kg10a = kgPlant * PLANTS_PER_10A[settings.season];
    const top = pestLossCauses(r.st.p).slice(0, 2).map((c) => `${RISK_NAME[c.id]} ${c.lossPct.toFixed(0)}`).join(', ') || '-';
    const planName = plan === 'basic' ? '기본' : plan === 'best' ? '최선' : plan === 'mine' ? '내 선택' : '반대로';
    if (plan === 'mine' && PLAY) {
      J.mine = {
        combo: name,
        playedAt: PLAY.playedAt,
        screen: PLAY.screen,
        growthPct: g.harvestPct,
        pestLossPct: p.harvestLossPct,
        finalPct: fin,
        kg10a,
        weeks: r.weekly.map((x, i) => ({
          week: x.week,
          date: x.date,
          cards: r.picks[i].cards.map((c) => ACTION_CARDS[c].label).join(', ') || '-',
          choice: r.picks[i].choice?.label ?? '',
          leafPct: x.leafPct,
          plantPct: x.plantPct,
          outbreaks: r.outbreaks.filter((o) => o.week === x.week).map((o) => RISK_NAME[o.id]).join(', '),
        })),
      };
    }
    log(`| ${name} | ${planName} | ${g.harvestPct}% | −${f1(p.harvestLossPct)}% | ${fin.toFixed(0)}% | ${f1(kgPlant)} | ${Math.round(kg10a).toLocaleString()} | ${top} |`);
    let bestCards: string | undefined;
    if (plan === 'best') {
      bestCards = r.picks.map((pk, i) => `${i + 1}:${pk.cards.join('+') || '-'}`).join(' ');
      out.push(`|  | ↳ 최선 카드 | ${bestCards} |  |  |  |  |  |`);
    }
    J.yield.push({ combo: name, season: settings.season, plan: planName, growthPct: g.harvestPct, pestLossPct: p.harvestLossPct, finalPct: fin, kgPlant, kg10a, top, bestCards });
  }
}

// ② 위기 피해
log('');
log('## ② 위기 피해');
log('');
log('위기 주 하나만 바꾸고 나머지 주는 기본 관리로 둔 판끼리 비교. 생육 쪽 차이(최종 수확률 %p)와 결과 화면 고정 손실(summary.ts, 폭염 9·저온 7·고습 6·일조 4 × (1 − 대응 효과))을 함께 적음');
log('"위기 없는 날씨"는 실측 날씨를 지울 수 없어 깔끔한 기준이 없음 → 극값만 잘라낸 가정 날씨(폭염: 낮 28°C로 자름, 저온: 밤 12°C로 올림, 일조 부족: 광량 1.5배)로 대신하고 따로 표시');
log('');
log('| 조합 | 주 | 위기 | 대응 안 함 | 추천 대응 | 위기 없는 날씨(가정) | 생육 차이(추천 − 안 함) | 고정 손실 안 함→추천 |');
log('|---|---|---|---|---|---|---|---|');
const FIXED: Record<string, number> = { heat: 9, cold: 7, humid: 6, dark: 4 };
for (const [name, file, settings] of COMBOS) {
  const weeks = load(file);
  const total = start(weeks, settings).g.calendar.totalWeeks;
  weeks.slice(0, total).forEach((w, idx) => {
    if (!w.event) return;
    const runWith = (pickAt: Pick, weekAlt?: WeekData) => {
      let st = start(weeks, settings);
      weeks.slice(0, total).forEach((x, i) => {
        const wk = i === idx && weekAlt ? weekAlt : x;
        st = step(st, wk, i === idx ? pickAt : basicPick(x)).st;
      });
      return finalPct(st);
    };
    const cards = basicCareCards(w.week);
    const rec = recommendedChoice(w.event);
    const none = runWith({ cards, choice: NO_RESPONSE });
    const good = runWith({ cards, choice: rec });
    const calm: WeekData = {
      ...w,
      event: undefined,
      temp: w.temp.map((t) => (t === null ? t : w.event!.kind === 'heat' ? Math.min(t, 28) : w.event!.kind === 'cold' ? Math.max(t, 12) : t)),
      light: w.event.kind === 'dark' ? w.light.map((l) => (l === null ? l : l * 1.5)) : w.light,
    };
    const noEvent = runWith({ cards }, calm);
    const fixedNone = Math.max(1, Math.round(FIXED[w.event.kind] * (1 - NO_RESPONSE.mitigation)));
    const fixedRec = Math.max(1, Math.round(FIXED[w.event.kind] * (1 - rec.mitigation)));
    J.crisis.push({ combo: name, week: w.week, title: w.event.title, kind: w.event.kind, none, good, goodLabel: rec.label, noEvent, fixedNone, fixedRec });
    log(`| ${name} | ${w.week} | ${w.event.title} | ${none.toFixed(1)}% | ${good.toFixed(1)}% (${rec.label}) | ${noEvent.toFixed(1)}% | ${(good - none >= 0 ? '+' : '')}${f1(good - none)}%p | ${fixedNone}% → ${fixedRec}% |`);
  });
}

// ②-2 논문 처리 재현 (정식 초기 저온·저일조, 시설원예·식물공장 30(4), 2021)
log('');
log('### ②-2 논문 처리를 게임에 그대로 넣어 보기');
log('');
log('논문: 정식 후 17~42일(26일) 저온 = 생육도일(기본 10°C) −5.5%, 저온+차광 = 여기에 일사량 −74.5%. 87일 누적 수량 대조 1,734 → 저온 1,131(−34.8%) → 저온+차광 854 g/포기(−50.7%)');
log('게임: 봄 판(3/16 정식)의 17~42일 온도를 같은 생육도일 감소(−5.5%)가 되게 일정하게 낮추고, 저온+차광은 광량도 ×0.255. 나머지는 기본 관리');
log('');
log('| 조합 | 대조(실측) | 저온 | 저온+차광 | 저온 변화 | 저온+차광 변화 | 논문 |');
log('|---|---|---|---|---|---|---|');
const DAY_FROM = 16;
const DAY_TO = 41;
function treat(weeks: WeekData[], delta: number, lightKeep: number): WeekData[] {
  return weeks.map((w, wi) => ({
    ...w,
    temp: w.temp.map((t, i) => {
      const day = wi * 7 + Math.floor(i / 48);
      return t !== null && day >= DAY_FROM && day <= DAY_TO ? t - delta : t;
    }),
    light: w.light.map((l, i) => {
      const day = wi * 7 + Math.floor(i / 48);
      return l !== null && day >= DAY_FROM && day <= DAY_TO ? l * lightKeep : l;
    }),
  }));
}
function gddWindow(weeks: WeekData[]) {
  let sum = 0;
  for (let day = DAY_FROM; day <= DAY_TO; day++) {
    const w = weeks[Math.floor(day / 7)];
    if (!w) break;
    const ts = w.temp.slice((day % 7) * 48, (day % 7) * 48 + 48).filter((t): t is number => t !== null);
    if (ts.length) sum += Math.max(0, (Math.max(...ts) + Math.min(...ts)) / 2 - 10);
  }
  return sum;
}
function basicFinal(weeks: WeekData[], settings: GameSettings) {
  let st = start(weeks, settings);
  for (const w of weeks.slice(0, st.g.calendar.totalWeeks)) st = step(st, w, basicPick(w)).st;
  return { fin: finalPct(st), growth: growthResult(st.g).harvestPct };
}
for (const [name, file, settings] of COMBOS.filter((c) => c[2].season === 'spring')) {
  const weeks = load(file);
  const target = gddWindow(weeks) * 0.945;
  let lo = 0;
  let hi = 10;
  for (let k = 0; k < 40; k++) {
    const mid = (lo + hi) / 2;
    if (gddWindow(treat(weeks, mid, 1)) > target) lo = mid;
    else hi = mid;
  }
  const delta = (lo + hi) / 2;
  const ctrl = basicFinal(weeks, settings);
  const cold = basicFinal(treat(weeks, delta, 1), settings);
  const dark = basicFinal(treat(weeks, delta, 0.255), settings);
  const drop = (a: number) => (ctrl.fin ? ((ctrl.fin - a) / ctrl.fin) * 100 : 0);
  J.paper.push({ combo: name, delta, ctrl: ctrl.fin, cold: cold.fin, dark: dark.fin, coldChange: -drop(cold.fin), darkChange: -drop(dark.fin) });
  log(`| ${name} (온도 −${delta.toFixed(2)}°C) | ${ctrl.fin.toFixed(1)}% | ${cold.fin.toFixed(1)}% | ${dark.fin.toFixed(1)}% | ${sgn(-drop(cold.fin))}% | ${sgn(-drop(dark.fin))}% | −34.8% / −50.7% |`);
}

// ③ 병해충
log('');
log('## ③ 병해충 (기본 관리, 약 안 침)');
for (const [name] of COMBOS) {
  const r = basicRuns[name];
  log('');
  log(`### ${name}`);
  log('');
  log('주별 잎 피해율(그 주 끝, %): ' + r.weekly.map((x) => `${x.week}주 ${f1(x.leafPct)}`).join(' · '));
  const byMonth = new Map<string, number[]>();
  for (const x of r.weekly) {
    const m = `${Number(x.date.slice(5, 7))}월`;
    byMonth.set(m, [...(byMonth.get(m) ?? []), x.leafPct]);
  }
  log('월별 잎 피해율(그 달 주 끝 값 중 최대, %): ' + [...byMonth].map(([m, v]) => `${m} ${f1(Math.max(...v))}`).join(' · '));
  log('발생(그 주 시작일): ' + (r.outbreaks.map((o) => `${RISK_NAME[o.id]} ${o.week}주(${o.date})`).join(' · ') || '없음'));
  J.pest.push({
    combo: name,
    weekly: r.weekly,
    outbreaks: r.outbreaks.map((o) => ({ name: RISK_NAME[o.id], week: o.week, date: o.date })),
    firstDays: pestLossCauses(r.st.p).map((c) => ({ name: RISK_NAME[c.id], day: c.firstDay, lossPct: c.lossPct, peak: c.peak, kind: c.kind })),
  });
  const first = pestLossCauses(r.st.p).map((c) => `${RISK_NAME[c.id]} ${c.firstDay}일째`).join(' · ');
  log('피해가 쌓이기 시작한 날(정식 후): ' + (first || '없음'));
}

mkdirSync('docs/검증', { recursive: true });
writeFileSync(`docs/검증/결과_${stamp}.md`, out.join('\n') + '\n', 'utf8');
writeFileSync('docs/검증/결과.json', JSON.stringify(J, null, 1), 'utf8');
console.log(`\n저장: docs/검증/결과_${stamp}.md`);
