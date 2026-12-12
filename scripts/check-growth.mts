/**
 * 생육 로직 검증 (npm run check:growth)
 *
 * 파주 센서 CSV(2025년)로 4가지 조합(온실 2 × 작형 2)의 주 데이터를 만들어
 * 1) 작기 달력이 기대 날짜(EXPECTED, 12/7 국내 화방 속도·4화방 기준)와 같은지 확인하고
 * 2) 관리 방식 5가지(아무것도 안 함, 기본 관리, 날씨 대응 등)의 수확 결과를 비교하고
 * 3) 기본 관리(물·곁순 번갈아)일 때의 주별 생육을 보여 줍니다.
 *
 * 주 데이터 JSON이 생기기 전까지 이 스크립트 안에서 CSV를 직접 읽어 주를 만듭니다.
 * 엔진 파일은 확장자 없이 서로를 불러서(import './actions'), Node가 .ts를 찾도록 resolve 훅을 답니다.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

// 앱 경로 별칭 '@/…' = src/… (tsconfig paths와 같게, 12/12 budget.ts의 '@/data/price.json' 때문에 추가)
const SRC = new URL('../src/', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('@/')) specifier = new URL(specifier.slice(2), SRC).href;
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith('.') || specifier.startsWith('file:')) return next(`${specifier}.ts`, context);
      throw error;
    }
  },
  // 앱(Metro)처럼 JSON을 import 속성 없이 불러오게 함 (scripts/pest/ts-hook.mjs와 같음)
  load(url, context, next) {
    if (url.endsWith('.json')) {
      return { format: 'module', source: `export default ${readFileSync(fileURLToPath(url), 'utf8')};`, shortCircuit: true };
    }
    return next(url, context);
  },
});

type Engine = typeof import('../src/engine/growth.ts');
type Actions = typeof import('../src/engine/actions.ts');
type Grade = typeof import('../src/engine/grade.ts');
type Choices = typeof import('../src/engine/event-choices.ts');
type Types = typeof import('../src/engine/types.ts');
type WeekEvent = import('../src/engine/types.ts').WeekEvent;
type EventChoice = import('../src/engine/types.ts').EventChoice;
type GameSettings = import('../src/engine/types.ts').GameSettings;
type GreenhouseType = import('../src/engine/types.ts').GreenhouseType;
type WeekData = import('../src/engine/types.ts').WeekData;
type CardId = import('../src/engine/types.ts').CardId;

const { createGrowth, growthResult, growWeek, plantDateOf, SEASON_DATES }: Engine = await import('../src/engine/growth.ts');
const { basicCareCards, cardSlots }: Actions = await import('../src/engine/actions.ts');
const { BASIC_PLAN, GOOD_PLAN, gradeGrowth, growthScore, recommendedChoice, simulateGrowth }: Grade = await import('../src/engine/grade.ts');
const { EVENT_CHOICES }: Choices = await import('../src/engine/event-choices.ts');
void (null as unknown as Types);

// 폴더 이름 앞에 ★ 같은 표시를 붙여도 찾도록 이름 일부로 찾음
const CSV_DIR = readdirSync('data').find((name) => name.includes('스마트팜시설별환경센서데이터'));
if (!CSV_DIR) throw new Error('data/ 안에 파주 센서 데이터 폴더가 없어요');
const CSV_NAME = readdirSync(`data/${CSV_DIR}`).find((name) => name.endsWith('.csv'));
const CSV = `data/${CSV_DIR}/${CSV_NAME}`;
const GREENHOUSE_NAME: Record<GreenhouseType, string> = { multi: '연동온실', single: '단동온실' };

/**
 * 기대 날짜 (적심, 첫 수확, 수확 종료). 12/7 국내 농가 화방 속도 + 4화방 적심으로 바꾼 뒤의 값.
 * 이전(Heuvelink 식·5화방) 값은 작형 기준 문서 2장 표: 단동 04-24/05-27/06-20, 10-05/11-07/12-18,
 * 연동 04-22/05-22/06-15, 10-04/11-03/12-20 — 문서 표도 새 값으로 고쳐야 함
 */
const EXPECTED: Record<string, [string, string, string]> = {
  'single-spring': ['04-22', '05-27', '06-19'],
  'single-autumn': ['10-07', '11-07', '12-20'],
  'multi-spring': ['04-20', '05-22', '06-13'],
  'multi-autumn': ['10-07', '11-03', '12-28'],
};

/** 기획서 6.4의 2025년 작기 안 이벤트 후보 (JSON이 생기기 전 임시로 주 데이터에 붙임) */
const EVENTS: Record<string, { from: string; to: string; kind: WeekEvent['kind']; title: string }[]> = {
  'multi-spring': [
    { from: '2025-03-29', to: '2025-03-31', kind: 'cold', title: '꽃샘추위' },
    { from: '2025-05-15', to: '2025-05-17', kind: 'humid', title: '고습' },
    { from: '2025-06-11', to: '2025-06-19', kind: 'heat', title: '초여름 고온' },
  ],
  'multi-autumn': [
    { from: '2025-09-10', to: '2025-09-15', kind: 'heat', title: '초가을 고온' },
    { from: '2025-09-24', to: '2025-10-08', kind: 'humid', title: '장기 고습·일조 부족' },
    { from: '2025-12-03', to: '2025-12-06', kind: 'cold', title: '초겨울 저온' },
  ],
  'single-autumn': [{ from: '2025-09-24', to: '2025-10-20', kind: 'humid', title: '장기 고습' }],
  'single-spring': [],
};

type Row = { temp: number | null; humidity: number | null; co2: number | null; light: number | null };
const num = (s: string | undefined) => (s === undefined || s.trim() === '' ? null : Number(s));

const rows = new Map<string, Row>();
for (const line of readFileSync(CSV, 'utf8').replace(/^﻿/, '').split(/\r?\n/).slice(1)) {
  const [date, time, type, temp, humidity, co2, light] = line.split(',');
  if (!date) continue;
  rows.set(`${type}|${date} ${time}`, { temp: num(temp), humidity: num(humidity), co2: num(co2), light: num(light) });
}

function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 정식일부터 작기 상한까지 7일씩 자른 주 데이터 */
function buildWeeks(settings: GameSettings): WeekData[] {
  const start = plantDateOf(settings);
  const cap = `${settings.year}-${SEASON_DATES[settings.season].cap}`;
  const weeks: WeekData[] = [];
  for (let w = 0; addDays(start, w * 7) <= cap; w++) {
    const startDate = addDays(start, w * 7);
    const week: WeekData = { week: w + 1, startDate, temp: [], humidity: [], co2: [], light: [] };
    for (let d = 0; d < 7; d++) {
      const date = addDays(startDate, d);
      for (let s = 0; s < 48; s++) {
        const time = `${String(Math.floor(s / 2)).padStart(2, '0')}:${s % 2 ? '30' : '00'}`;
        const row = date <= cap ? rows.get(`${GREENHOUSE_NAME[settings.greenhouse]}|${date} ${time}`) : undefined;
        week.temp.push(row?.temp ?? null);
        week.humidity.push(row?.humidity ?? null);
        week.co2.push(row?.co2 ?? null);
        week.light.push(row?.light ?? null);
      }
    }
    const end = addDays(startDate, 6);
    const ev = EVENTS[`${settings.greenhouse}-${settings.season}`].find((e) => e.from <= end && e.to >= startDate);
    if (ev) week.event = { id: `${ev.kind}-${ev.from}`, kind: ev.kind, title: ev.title, source: '기획서 6.4', detail: '' };
    weeks.push(week);
  }
  return weeks;
}

const choiceOf = (kind: WeekEvent['kind'], id: string) => EVENT_CHOICES[kind].find((c) => c.id === id) as EventChoice;
const limit = (week: WeekData, cards: CardId[]) => cards.slice(0, cardSlots(week));

const PLANS: { name: string; plan: (week: WeekData) => { cards: CardId[]; choice?: EventChoice } }[] = [
  { name: '아무것도 안 함', plan: () => ({ cards: [] }) },
  { name: '기본 관리 (물·곁순 번갈아)', plan: BASIC_PLAN },
  { name: '모범 대응 (기본 + 날씨 + 추천 위기 선택)', plan: GOOD_PLAN },
  { name: '기본 + 매주 환기', plan: (w) => ({ cards: limit(w, [...basicCareCards(w.week), 'vent']) }) },
  { name: '매주 환기·차광 (물·곁순 없음)', plan: (w) => ({ cards: limit(w, ['vent', 'shade', 'lighting']) }) },
  { name: '모범 + 폭염엔 환기+차광막', plan: (w) => { const g = GOOD_PLAN(w); return w.event?.kind === 'heat' ? { choice: choiceOf('heat', 'vent-shade'), cards: limit(w, [...basicCareCards(w.week), 'lighting']) } : g; } },
  { name: '모범 + 폭염엔 포그', plan: (w) => { const g = GOOD_PLAN(w); return w.event?.kind === 'heat' ? { choice: choiceOf('heat', 'fog'), cards: limit(w, [...basicCareCards(w.week), 'vent', 'shade']) } : g; } },
];
void recommendedChoice;

let allMatch = true;
for (const greenhouse of ['single', 'multi'] as const) {
  for (const season of ['spring', 'autumn'] as const) {
    const settings: GameSettings = { greenhouse, season, year: 2025 };
    const weeks = buildWeeks(settings);
    const cal = createGrowth(weeks, settings).calendar;
    const playWeeks = weeks.slice(0, cal.totalWeeks);

    const got = [cal.toppingDate, cal.firstHarvestDate, cal.harvestEndDate].map((d) => d?.slice(5) ?? '-');
    const want = EXPECTED[`${greenhouse}-${season}`];
    const ok = got.every((g, i) => g === want[i]);
    allMatch &&= ok;

    console.log(`\n=== ${GREENHOUSE_NAME[greenhouse]} · ${season === 'spring' ? '반촉성' : '억제'} (${cal.totalWeeks}주) ===`);
    console.log(`달력  적심 ${got[0]}  첫 수확 ${got[1]}  종료 ${got[2]}   문서 ${want.join(' / ')}  ${ok ? '✔ 일치' : '✘ 다름'}`);
    console.log('화방  ' + cal.trusses.map((t) => `${t.no}: ${t.flowerDate.slice(5)}→${t.harvestDate?.slice(5) ?? '못 익음'}`).join('  '));

    const eventWeeks = playWeeks.filter((w) => w.event).map((w) => `${w.week}주 ${w.event?.title}`);
    console.log(`위기 주 (카드 2장 + 위기 대응): ${eventWeeks.join(', ') || '없음'}`);
    console.log('[관리 방식별 결과]');
    for (const p of PLANS) {
      const res = simulateGrowth(weeks, settings, p.plan);
      const g = gradeGrowth(res, weeks, settings);
      const l = res.lostBy;
      console.log(
        `  ${p.name.padEnd(30)} 수확률 ${String(res.harvestPct).padStart(3)}%  상품 ${String(res.premiumPct).padStart(3)}%  ${String(res.yieldKg).padStart(4)}kg  ` +
          `점수 ${growthScore(res).toFixed(1).padStart(5)}  등급 ${g.grade.padEnd(2)}  잃은 열매: 고온 ${l.heat} 밤고온 ${l.warmNight} 저온 ${l.cold} 열과 ${l.crack}`,
      );
    }
    const g0 = gradeGrowth(simulateGrowth(weeks, settings, BASIC_PLAN), weeks, settings);
    console.log(`  (등급 기준: 기본 관리 ${g0.basicScore}점 ~ 모범 대응 ${g0.goodScore}점)`);

    console.log('[기본 관리일 때 주별]');
    let growth = createGrowth(weeks, settings);
    for (const week of playWeeks) {
      const { growth: next, report: r } = growWeek(growth, week, basicCareCards(week.week));
      growth = next;
      const lost = r.losses.heat + r.losses.warmNight + r.losses.cold + r.losses.crack;
      console.log(
        `  ${String(r.week).padStart(2)}주 ${week.startDate.slice(5)} ${r.stage.padEnd(8)} ` +
          `고온 ${String(r.hotHours).padStart(4)}h 밤고온 ${String(r.warmNightHours).padStart(4)}h 저온 ${String(r.coldHours).padStart(4)}h ` +
          `낮습 ${String(r.humidDayHours).padStart(4)}h 빛부족 ${r.lowLightDays}일 수분 ${String(r.water).padStart(3)} ` +
          `활력 ${growth.vitality.toFixed(0).padStart(3)} 잃은 열매 ${lost.toFixed(1)}  ${r.milestones.join(', ')}`,
      );
    }
  }
}

console.log(allMatch ? '\n작기 달력 4가지 모두 문서와 일치' : '\n⚠ 문서와 다른 달력이 있음');
process.exitCode = allMatch ? 0 : 1;
