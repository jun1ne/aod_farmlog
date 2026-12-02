// 실행: node scripts/pest/pest-cards.ts 결과.txt  — 매주 같은 카드를 쓸 때 발생 비교 (원본 CSV 필요)
// 단동·연동에서 카드를 매주 쓰면 병이 얼마나 줄어드는지
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assessPests, createPestState, RISK_NAME } from '../../src/engine/pest.ts';
const CSV = fileURLToPath(new URL('../../data/경기도 파주시_스마트팜시설별환경센서데이터_20260921/경기도 파주시_스마트팜시설별환경센서데이터_20260921.csv', import.meta.url));
const rows: Record<string, { k: string; t: number | null; h: number | null }[]> = { 연동온실: [], 단동온실: [] };
for (const l of readFileSync(CSV, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).slice(1)) {
  if (!l) continue;
  const [date, hm, kind, t, h] = l.split(',');
  const n = (v: string) => (v === '' ? null : Number(v));
  rows[kind]?.push({ k: date + hm, t: n(t), h: n(h) });
}
for (const k in rows) rows[k].sort((a, b) => a.k.localeCompare(b.k));
let out = '';
function run(kind: string, from: string, to: string, plan: (w: number) => string[]) {
  const r = rows[kind].filter((x) => x.k.slice(0, 10) >= from && x.k.slice(0, 10) <= to);
  let s = createPestState(from);
  const ob: string[] = [];
  let maxTop = '';
  for (let w = 0; w * 336 < r.length; w++) {
    const sl = r.slice(w * 336, w * 336 + 336);
    const res = assessPests(s, sl.map((x) => x.t), sl.map((x) => x.h), { cards: plan(w) as never, flowering: w >= 3 });
    s = res.state;
    for (const id of res.report.newOutbreaks) ob.push(`${RISK_NAME[id]}(${w + 1}주)`);
  }
  maxTop = Object.entries(s.risk).filter(([, v]) => v >= 40).map(([k, v]) => `${RISK_NAME[k as keyof typeof RISK_NAME]} ${Math.round(v)}`).join(', ');
  return `발생: ${ob.join(', ') || '없음'} | 끝 주의 이상: ${maxTop || '없음'}`;
}
const plans: [string, (w: number) => string[]][] = [
  ['카드 없음', () => []],
  ['환기 매주', () => ['vent']],
  ['커튼 매주', () => ['curtain']],
  ['환기+커튼 매주', () => ['vent', 'curtain']],
  ['환기+커튼+방제(3주마다)', (w) => ['vent', 'curtain', ...(w % 3 === 2 ? ['pestControl'] : [])]],
];
for (const kind of ['단동온실', '연동온실'])
  for (const [a, b, l] of [['2025-03-15', '2025-06-10', '봄'], ['2025-09-22', '2025-12-31', '촉성']]) {
    out += `\n### ${kind} ${l}\n`;
    for (const [name, p] of plans) out += `${name}: ${run(kind, a, b, p)}\n`;
  }
writeFileSync(process.argv[2], out);
