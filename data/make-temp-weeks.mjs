// ⚠ 임시 주 단위 데이터 — 병해충 계산을 실제 파주 날씨로 시험해 보려고 만든 것 (작성: 최준원, 12-02)
// 박서우의 정식 정제 스크립트·JSON이 나오면 그것으로 바꾸고 이 파일과 결과 JSON은 지운다.
//
//   npm run data:temp-weeks
//
// 원본: data/경기도 파주시_스마트팜시설별환경센서데이터_20260921/ 의 CSV (공공데이터포털 15166898, gitignore)
// 결과: src/data/{multi|single}_2025_{spring|autumn}.json  (WeekData[], 모양은 README "데이터 형식", autumn = 가을 억제재배)
//
// 정제는 하지 않는다: 빈 값은 null 그대로, 습도 100%도 그대로(실제 고습, 근거 문서 05 9절).
// 위기 이벤트(event): 12-03 시험용으로 실측값에서 자동 추출해 넣음 (노션 7.4 기준, 7.4 특별 이벤트 로직이 나오면 교체).
//   3일 넘게 이어진 구간만: 고온 = 하루 최고 30°C 이상, 저온 = 밤(18~06시) 최저 10°C 미만,
//   일조 부족 = 하루 광량 합 < 최근 28일 상위 10% × 0.5 (병해충 흐린 날 기준과 같음).
//   고습은 넣지 않음 — 같은 습도를 병해충이 이미 계산해서 두 번 벌주지 않게 (병해충 문서 10.1 6번).
//   여러 주에 걸친 위기는 시작한 주에만 넣음(그 주가 차 있으면 위기가 이어지는 다음 주). 한 주에 둘 이상이면 먼저 시작한 것.
//   실데이터로 받을지 확률로 넣을지는 결정 대기 (docs/코드설명/00_개요_결정사항.txt 4절)
// 작형 기간(박서우 「팜로그 토마토 작형(작기) 기준 및 근거」, 12-02): 반촉성(봄) 3/16 정식 → 6/15~20 수확 종료,
//   억제(가을) 9/9 정식 → 12/18~20 종료. 주 단위로 끊어 봄 14주(~6/21), 가을 16주(~12/29)
//   (12-07 박서우: 국내 농가 화방 속도·4화방 적심으로 연동 억제 수확 종료가 12/28이 되어 가을을 15주 → 16주로 늘림)

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = join(ROOT, 'data', '경기도 파주시_스마트팜시설별환경센서데이터_20260921');
const csvName = readdirSync(SRC_DIR).find((f) => f.endsWith('.csv'));
if (!csvName) throw new Error(`CSV가 없어요: ${SRC_DIR}`);

const PLANS = [
  { season: 'spring', start: '2025-03-16', weeks: 14 },
  { season: 'autumn', start: '2025-09-09', weeks: 16 },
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

// ── 위기 구간 자동 추출 (시험용) ──
const HOUSE_WORD = { 연동온실: '연동', 단동온실: '단동' };
const md = (date) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;

/** 하루 값: 최고 온도, 밤 최저 온도, 광량 합·칸 수 */
function dayStats(kind, date) {
  let tmax = -Infinity, nmin = Infinity, lsum = 0, lcount = 0;
  for (let s = 0; s < SLOTS_PER_DAY; s++) {
    const v = table[kind].get(`${date}#${s}`);
    if (!v) continue;
    const [t, , , lux] = v;
    if (t != null) {
      tmax = Math.max(tmax, t);
      if (s < 12 || s >= 36) nmin = Math.min(nmin, t);
    }
    if (lux != null) {
      lsum += lux;
      lcount++;
    }
  }
  return { tmax, nmin, lsum, lcount };
}

function quantile(values, q) {
  const v = [...values].sort((a, b) => a - b);
  const pos = (v.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return v[lo] + (v[hi] - v[lo]) * (pos - lo);
}

/** 작기 안에서 3일 넘게 이어진 고온·저온·일조 부족 구간 → 주차별 이벤트 */
function findEvents(key, kind, plan) {
  const lastDay = addDays(plan.start, plan.weeks * 7 - 1);
  const days = [];
  const hist = [];
  for (let date = addDays(plan.start, -35); date <= lastDay; date = addDays(date, 1)) {
    const st = dayStats(kind, date);
    const ref = hist.length >= 7 ? quantile(hist.slice(-28), 0.9) : null;
    if (st.lcount >= 40) {
      st.dark = ref != null && st.lsum < ref * 0.5;
      hist.push(st.lsum);
    } else st.dark = false;
    if (date >= plan.start) days.push({ date, ...st });
  }
  const spans = [];
  const rules = [
    ['heat', (d) => d.tmax >= 30],
    ['cold', (d) => d.nmin < 10],
    ['dark', (d) => d.dark],
  ];
  for (const [ek, test] of rules) {
    let run = [];
    for (const d of [...days, null]) {
      if (d && test(d)) run.push(d);
      else {
        if (run.length >= 3) spans.push({ kind: ek, days: run });
        run = [];
      }
    }
  }
  spans.sort((a, b) => a.days[0].date.localeCompare(b.days[0].date));
  const byWeek = new Map();
  for (const sp of spans) {
    const first = sp.days[0].date;
    const last = sp.days[sp.days.length - 1].date;
    // 시작한 주가 이미 차 있으면, 위기가 이어지는 다음 주로 (긴 구간이 묻히지 않게)
    const weekOf = (date) => Math.floor((Date.parse(date) - Date.parse(plan.start)) / 86400000 / 7);
    let w = weekOf(first);
    while (byWeek.has(w) && w < weekOf(last)) w++;
    if (byWeek.has(w)) continue;
    const n = sp.days.length;
    const range = `${md(first)}~${md(last)}`;
    const hot = Math.max(...sp.days.map((d) => d.tmax)).toFixed(1);
    const cold = Math.min(...sp.days.map((d) => d.nmin)).toFixed(1);
    const text = {
      heat: [`한낮 고온 ${n}일`, `${range} ${n}일 동안 낮 최고 ${hot}°C까지 올랐어요. 꽃가루가 약해지기 전에 손을 쓸까요?`],
      cold: [`밤 저온 ${n}일`, `${range} ${n}일 동안 밤 최저 ${cold}°C까지 내려갔어요. 밤 10°C 아래면 생육이 멈춰요. 어떻게 할까요?`],
      dark: [`흐린 날 ${n}일`, `${range} ${n}일 동안 해가 거의 안 들었어요. 빛이 모자라면 열매가 덜 자라요. 어떻게 할까요?`],
    }[sp.kind];
    byWeek.set(w, {
      id: `${sp.kind}-${key}-${plan.season}-${first.slice(5)}`,
      kind: sp.kind,
      title: text[0],
      source: `파주 ${HOUSE_WORD[kind]}온실 실측 · 2025 ${range} (시험용 자동 추출)`,
      detail: text[1],
    });
  }
  return byWeek;
}

for (const [key, kind] of Object.entries(KINDS)) {
  for (const plan of PLANS) {
    const events = findEvents(key, kind, plan);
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
      if (events.has(w)) week.event = events.get(w);
      weeks.push(week);
    }
    const nulls = weeks.reduce((n, w) => n + w.temp.filter((v) => v == null).length, 0);
    const out = join(ROOT, 'src', 'data', `${key}_2025_${plan.season}.json`);
    writeFileSync(out, JSON.stringify(weeks));
    console.log(`${key}_2025_${plan.season}.json  ${plan.weeks}주 (${weeks[0].startDate}~), 온도 빈 칸 ${nulls}`);
    for (const wk of weeks) if (wk.event) console.log(`   ${wk.week}주 차 ${wk.event.kind} ${wk.event.title} — ${wk.event.source}`);
  }
}
