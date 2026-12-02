// 실행: node scripts/pest/pest-real.ts 결과.txt  — 파주 2025 실데이터 월별 감염·발생 (data/ 의 원본 CSV 필요)
// 파주 실측 2025년으로 병해충 계산 시험
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assessPests, createPestState, cleanHumidity, RISK_NAME } from '../../src/engine/pest.ts';

const CSV = fileURLToPath(new URL('../../data/경기도 파주시_스마트팜시설별환경센서데이터_20260921/경기도 파주시_스마트팜시설별환경센서데이터_20260921.csv', import.meta.url));
const OUT = process.argv[2];

type Row = { date: string; hm: string; temp: number | null; rh: number | null; light: number | null };
const rows: Record<string, Row[]> = { 연동온실: [], 단동온실: [] };
const lines = readFileSync(CSV, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).slice(1);
for (const l of lines) {
  if (!l) continue;
  const [date, hm, kind, t, h, , lx] = l.split(',');
  const num = (v: string) => (v === '' || v == null ? null : Number(v));
  rows[kind]?.push({ date, hm, temp: num(t), rh: num(h), light: num(lx) });
}

// 한 시설의 기간 칸 배열 (시각 빠짐 없이 30분 간격이라는 기획서 3.1 확인 사항을 다시 검사)
function series(kind: string, from: string, to: string) {
  const r = rows[kind].filter((x) => x.date >= from && x.date <= to).sort((a, b) => (a.date + a.hm).localeCompare(b.date + b.hm));
  return r;
}

let out = '';
const log = (s = '') => {
  out += s + '\n';
};

function run(kind: string, from: string, to: string, label: string, rhMode: 'raw' | 'drop100', useLight = true) {
  const r = series(kind, from, to);
  const temp = r.map((x) => x.temp);
  const rh = cleanHumidity(r.map((x) => x.rh), rhMode);
  const light = r.map((x) => x.light);
  const cloudyByMonth: Record<string, number> = {};
  const firstHm = r[0]?.hm;
  let state = createPestState(from);
  const monthly: Record<string, Record<string, number>> = {};
  const wetByMonth: Record<string, number> = {};
  const genByMonth: Record<string, Record<string, number>> = {};
  const outbreakAt: Record<string, string> = {};
  // 하루씩 넣기 (어떤 묶음이든 결과 같음)
  for (let d = 0; d * 48 < r.length; d++) {
    const sl = [d * 48, d * 48 + 48];
    const month = r[sl[0]].date.slice(0, 7);
    const res = assessPests(state, temp.slice(...sl), rh.slice(...sl), {
      flowering: true,
      humidityMode: rhMode,
      light: useLight ? light.slice(...sl) : undefined,
    });
    state = res.state;
    cloudyByMonth[month] = (cloudyByMonth[month] ?? 0) + res.report.cloudyDays;
    monthly[month] ??= {};
    for (const [k, v] of Object.entries(res.report.infections)) monthly[month][k] = (monthly[month][k] ?? 0) + (v as number);
    wetByMonth[month] = (wetByMonth[month] ?? 0) + res.report.wetHours;
    genByMonth[month] ??= {};
    for (const [k, v] of Object.entries(res.report.newGenerations)) genByMonth[month][k] = (genByMonth[month][k] ?? 0) + (v as number);
    for (const id of res.report.newOutbreaks) outbreakAt[id] = r[sl[0]].date;
  }
  const nullT = temp.filter((v) => v == null).length;
  const nullH = rh.filter((v) => v == null).length;
  log(`\n### ${label} — ${kind} ${from}~${to} (칸 ${r.length}, 시작 ${firstHm}, 온도 빈칸 ${nullT}, 습도 빈칸 ${nullH}, 습도 처리 ${rhMode}, 흐린 날 판정 ${useLight ? '함' : '안 함'})`);
  const ids = ['grayMold', 'whiteMold', 'lateBlight', 'leafMold', 'powderyMildew', 'earlyBlight'];
  log('월\t젖음h\t' + ids.map((i) => RISK_NAME[i as keyof typeof RISK_NAME]).join('\t') + '\t해충세대(총채/가루이/응애/진딧물)\t흐린날');
  for (const m of Object.keys(monthly).sort()) {
    const g = genByMonth[m] ?? {};
    log(
      `${m}\t${Math.round(wetByMonth[m])}\t` +
        ids.map((i) => (i === 'earlyBlight' ? '-' : monthly[m][i] ?? 0)).join('\t') +
        `\t${g.thrips ?? 0}/${g.whitefly ?? 0}/${g.spiderMite ?? 0}/${g.aphid ?? 0}\t${cloudyByMonth[m] ?? 0}`,
    );
  }
  log('발생(위험 3일): ' + (Object.entries(outbreakAt).map(([k, v]) => `${RISK_NAME[k as keyof typeof RISK_NAME]} ${v}`).join(', ') || '없음'));
  log('끝 점수 top: ' + JSON.stringify(Object.entries(state.risk).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${RISK_NAME[k as keyof typeof RISK_NAME]} ${Math.round(v)}`)) + ` · 겹무늬 DSV ${state.dsvSum}`);
}

// 습도 분포 (단동 100% 문제)
for (const kind of ['연동온실', '단동온실']) {
  const r = series(kind, '2025-01-01', '2025-12-31').filter((x) => x.rh != null);
  const n = r.length;
  const c100 = r.filter((x) => x.rh === 100).length;
  const c90 = r.filter((x) => (x.rh as number) >= 90).length;
  log(`${kind} 2025 습도: 칸 ${n}, 100% ${((c100 / n) * 100).toFixed(1)}%, 90% 이상 ${((c90 / n) * 100).toFixed(1)}%`);
}

for (const kind of ['연동온실', '단동온실']) run(kind, '2025-01-01', '2025-12-31', '2025 1년', 'raw');
for (const kind of ['연동온실', '단동온실']) run(kind, '2025-01-01', '2025-12-31', '2025 1년 (흐린 날 판정 없이, 비교용)', 'raw', false);
run('단동온실', '2025-01-01', '2025-12-31', '2025 1년 (단동 100% 칸 빼고)', 'drop100');
// 작형별 (기획서 6.1: 봄재배 3월 중순 정식~6월 상순, 촉성 9월 하순 정식~)
for (const kind of ['연동온실', '단동온실']) {
  run(kind, '2025-03-15', '2025-06-10', '봄재배', 'raw');
  run(kind, '2025-09-22', '2025-12-31', '촉성재배', 'raw');
}
for (const [a, b, l] of [['2025-03-15', '2025-06-10', '봄재배'], ['2025-09-22', '2025-12-31', '촉성재배']]) run('단동온실', a, b, l + ' (100% 칸 빼고)', 'drop100');
writeFileSync(OUT, out);
console.log('done');
