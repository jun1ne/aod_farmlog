// ⚠ 임시 주 단위 데이터 — 병해충 계산을 실제 파주 날씨로 시험해 보려고 만든 것 (작성: 최준원, 12-02)
// 박서우의 정식 정제 스크립트·JSON이 나오면 그것으로 바꾸고 이 파일과 결과 JSON은 지운다.
//
//   npm run data:temp-weeks
//
// 원본: data/경기도 파주시_스마트팜시설별환경센서데이터_20260921/ 의 CSV (공공데이터포털 15166898, gitignore)
// 결과: src/data/{multi|single}_2025_{spring|forcing}.json  (WeekData[], 모양은 README "데이터 형식", forcing = 가을 억제재배)
//
// 정제는 하지 않는다: 빈 값은 null 그대로, 습도 100%도 그대로(실제 고습, 근거 문서 05 9절).
// 위기 이벤트(event)는 박서우가 뽑을 부분이라 넣지 않는다.
// 작형 기간(박서우 「팜로그 토마토 작형(작기) 기준 및 근거」, 12-02): 반촉성(봄) 3/16 정식 → 6/15~20 수확 종료,
//   억제(가을) 9/9 정식 → 12/18~20 종료. 주 단위로 끊어 봄 14주(~6/21), 가을 15주(~12/22)

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = join(ROOT, 'data', '경기도 파주시_스마트팜시설별환경센서데이터_20260921');
const csvName = readdirSync(SRC_DIR).find((f) => f.endsWith('.csv'));
if (!csvName) throw new Error(`CSV가 없어요: ${SRC_DIR}`);

const PLANS = [
  { season: 'spring', start: '2025-03-16', weeks: 14 },
  { season: 'forcing', start: '2025-09-09', weeks: 15 },
];
const KINDS = { multi: '연동온실', single: '단동온실' };
const SLOTS_PER_DAY = 48;

/** "관측시분" 값을 그날의 칸 번호(0~47)로 */
function slotOf(hm) {
  const digits = String(hm).replace(/\D/g, '').padStart(4, '0');
  const h = Number(digits.slice(0, 2));
  const m = Number(digits.slice(2, 4));
  return h * 2 + (m >= 30 ? 1 : 0);
}

function addDays(date, n) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const num = (v) => (v === '' || v == null ? null : Number(v));

// 날짜·칸 → 값
const table = { 연동온실: new Map(), 단동온실: new Map() };
const lines = readFileSync(join(SRC_DIR, csvName), 'utf8').replace(/^﻿/, '').split(/\r?\n/);
for (const line of lines.slice(1)) {
  if (!line) continue;
  const [date, hm, kind, t, h, co2, lux] = line.split(',');
  table[kind]?.set(`${date}#${slotOf(hm)}`, [num(t), num(h), num(co2), num(lux)]);
}

for (const [key, kind] of Object.entries(KINDS)) {
  for (const plan of PLANS) {
    const weeks = [];
    for (let w = 0; w < plan.weeks; w++) {
      const startDate = addDays(plan.start, w * 7);
      const week = { week: w + 1, startDate, temp: [], humidity: [], co2: [], light: [] };
      for (let d = 0; d < 7; d++) {
        const date = addDays(startDate, d);
        for (let s = 0; s < SLOTS_PER_DAY; s++) {
          const v = table[kind].get(`${date}#${s}`) ?? [null, null, null, null];
          week.temp.push(v[0]);
          week.humidity.push(v[1]);
          week.co2.push(v[2]);
          week.light.push(v[3]);
        }
      }
      weeks.push(week);
    }
    const nulls = weeks.reduce((n, w) => n + w.temp.filter((v) => v == null).length, 0);
    const out = join(ROOT, 'src', 'data', `${key}_2025_${plan.season}.json`);
    writeFileSync(out, JSON.stringify(weeks));
    console.log(`${key}_2025_${plan.season}.json  ${plan.weeks}주 (${weeks[0].startDate}~), 온도 빈 칸 ${nulls}`);
  }
}
