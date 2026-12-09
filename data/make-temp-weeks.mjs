// ⚠ 임시 주 단위 데이터 — 병해충 계산을 실제 파주 날씨로 시험해 보려고 만든 것 (작성: 최준원, 12-02)
// 박서우의 정식 정제 스크립트·JSON이 나오면 그것으로 바꾸고 이 파일과 결과 JSON은 지운다.
//
//   npm run data:temp-weeks
//
// 원본: data/경기도 파주시_스마트팜시설별환경센서데이터_20260921/ 의 CSV (공공데이터포털 15166898, gitignore)
// 결과: src/data/{multi|single}_2025_{spring|autumn}.json  (WeekData[], 모양은 README "데이터 형식", autumn = 가을 억제재배)
//
// 정제: 원본 CSV는 고치지 않고, 이 스크립트가 읽을 때만 처리한다 (12-08 박서우 결정, 노션 7.4).
//   습도 100%는 그대로 (실제 고습, 근거 문서 05 9절 — 그 기간 기상청 ASOS 강수와 겹침).
//   센서 정지(빈 칸)는 fillGaps()로 채우고 그 칸 번호를 week.filled에 남긴다. 규칙은 fillGaps() 위 주석.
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
// 폴더에 다른 CSV(작기 구간만 자른 사본 등)도 있어서, 공공데이터포털에서 받은 원본 이름으로 고른다
const csvName = readdirSync(SRC_DIR).find((f) => f.endsWith('_20260921.csv'));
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

// ── 센서 정지(빈 칸) 채우기 ──
// 1) 다시 켜진 직후 칸: 네 값이 모두 빈 칸이 끝난 바로 다음 칸이 그다음 칸과 네 값 모두 똑같으면 그 칸도 빈 칸으로 본다.
//    원본 전체에서 빈 칸이 끝난 뒤 첫 값이 다음 칸과 같은 경우가 단동 217번 중 199번, 연동 81번 중 70번
//    (30분 평균값이라 네 값이 우연히 같을 가능성은 낮음 → 센서가 켜지며 값을 앞 칸에 복사한 것으로 판단).
//    빈 칸과 상관없이 같은 값이 이어진 경우는 어느 쪽이 복사인지 근거가 없어 그대로 둔다.
// 2) 값마다(온도·습도·CO₂·광량) 이어진 빈 칸을 앞뒤 실측값으로 채운다.
//    - SHAPE_MIN칸(2시간) 미만: 앞뒤 값을 직선으로 (1칸이면 앞뒤 평균). 짧은 구간은 하루 최고·최저를 놓칠 일이 적고,
//      이웃 날 모양을 더하면 그날과 날씨(구름)가 다를 때 오히려 틀어짐 (12/10에 낮 광량이 0으로 채워진 것을 보고 정함)
//    - SHAPE_MIN칸 이상: 직선 + 이웃 날(앞뒤 1일) 같은 시각의 모양. 이웃 날도 같은 구간을 직선으로 이었을 때 실제 값이
//      직선보다 얼마나 높았는지를 시각별로 구해 평균을 더한다 → 앞뒤 실측은 맞추고 낮 최고 온도 같은 하루 흐름은 살림.
//      이웃 날에 빈 칸이 있으면 그날은 빼고, 둘 다 없으면 직선만.
//    - MAX_FILL칸(6시간)보다 긴 정지는 채우지 않고 null로 둔다 (예: 2023-09-18~22 약 4일 정지. 2025년 작기 안에는 없음).
//    습도는 100 이하, CO₂·광량은 0 이상으로 자른다. 소수 둘째 자리까지.
// 2025년 작기 안에서 채우는 곳(단동만, 연동은 없음): 5/28 13:30~16:00, 6/5 12:30~13:00, 9/30 18:30~19:00,
//   12/10 10:30~11:00(광량은 10:00~11:00과 17:30도). 노션 7.4 「온실 센서 데이터 전처리」에 같은 내용.
const MAX_FILL = 12;
const SHAPE_MIN = 4;
const VAR_LIMITS = [
  [-Infinity, Infinity], // 온도
  [0, 100], // 습도
  [0, Infinity], // CO₂
  [0, Infinity], // 광량
];
/** 채운 칸의 `${date}#${slot}` 키 (온실별) */
const filledKeys = { 연동온실: new Set(), 단동온실: new Set() };

function fillGaps(kind) {
  const map = table[kind];
  const dates = [...new Set([...map.keys()].map((k) => k.split('#')[0]))].sort();
  const keys = [];
  for (let date = dates[0]; date <= dates[dates.length - 1]; date = addDays(date, 1))
    for (let s = 0; s < SLOTS_PER_DAY; s++) keys.push(`${date}#${s}`);
  const rows = keys.map((k) => [...(map.get(k) ?? [null, null, null, null])]);
  const orig = rows.map((r) => [...r]);
  const allNull = (r) => r.every((v) => v == null);
  const same = (a, b) => a.every((v, j) => v != null && v === b[j]);

  // 1) 다시 켜진 직후 복사된 칸
  let restartCopies = 0;
  for (let i = 1; i + 1 < rows.length; i++) {
    if (allNull(orig[i - 1]) && !allNull(orig[i]) && same(orig[i], orig[i + 1])) {
      rows[i] = [null, null, null, null];
      orig[i] = [null, null, null, null];
      restartCopies++;
    }
  }

  // 2) 값마다 빈 칸 채우기
  const round = (v) => Math.round(v * 100) / 100;
  for (let j = 0; j < 4; j++) {
    const [lo, hi] = VAR_LIMITS[j];
    let i = 0;
    while (i < rows.length) {
      if (orig[i][j] != null) {
        i++;
        continue;
      }
      let end = i;
      while (end + 1 < rows.length && orig[end + 1][j] == null) end++;
      const p = i - 1, n = end + 1, len = end - i + 1;
      if (p >= 0 && n < rows.length && len <= MAX_FILL) {
        const a = orig[p][j], b = orig[n][j];
        const lin = (k) => a + ((b - a) * (k - p)) / (n - p);
        // 이웃 날 모양 (2칸 이상일 때)
        const shapes = [];
        if (len >= SHAPE_MIN) {
          for (const d of [-SLOTS_PER_DAY, SLOTS_PER_DAY]) {
            if (p + d < 0 || n + d >= rows.length) continue;
            const seg = [];
            for (let k = p + d; k <= n + d; k++) seg.push(orig[k][j]);
            if (seg.some((v) => v == null)) continue;
            const na = seg[0], nb = seg[seg.length - 1];
            shapes.push(seg.map((v, k) => v - (na + ((nb - na) * k) / (n - p))));
          }
        }
        for (let k = i; k <= end; k++) {
          let v = lin(k);
          if (shapes.length) v += shapes.reduce((s, sh) => s + sh[k - p], 0) / shapes.length;
          rows[k][j] = round(Math.min(hi, Math.max(lo, v)));
          filledKeys[kind].add(keys[k]);
        }
      }
      i = end + 1;
    }
  }
  keys.forEach((k, idx) => {
    if (!allNull(rows[idx]) || map.has(k)) map.set(k, rows[idx]);
  });
  return restartCopies;
}
for (const kind of Object.values(KINDS)) fillGaps(kind);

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
      const filled = [];
      for (let d = 0; d < 7; d++) {
        const date = addDays(startDate, d);
        for (let s = 0; s < SLOTS_PER_DAY; s++) {
          if (filledKeys[kind].has(`${date}#${s}`)) filled.push(d * SLOTS_PER_DAY + s);
          const v = table[kind].get(`${date}#${s}`) ?? [null, null, null, null];
          week.temp.push(v[0]);
          week.humidity.push(v[1]);
          week.co2.push(v[2]);
          week.light.push(v[3]);
        }
      }
      if (filled.length) week.filled = filled;
      if (events.has(w)) week.event = events.get(w);
      weeks.push(week);
    }
    const nulls = weeks.reduce(
      (n, w) => n + ['temp', 'humidity', 'co2', 'light'].reduce((m, f) => m + w[f].filter((v) => v == null).length, 0),
      0,
    );
    const out = join(ROOT, 'src', 'data', `${key}_2025_${plan.season}.json`);
    writeFileSync(out, JSON.stringify(weeks));
    console.log(`${key}_2025_${plan.season}.json  ${plan.weeks}주 (${weeks[0].startDate}~), 남은 빈 값 ${nulls}`);
    for (const wk of weeks) {
      if (!wk.filled) continue;
      const at = wk.filled.map((i) => {
        const date = addDays(wk.startDate, Math.floor(i / SLOTS_PER_DAY));
        const s = i % SLOTS_PER_DAY;
        return `${md(date)} ${String(Math.floor(s / 2)).padStart(2, '0')}:${s % 2 ? '30' : '00'}`;
      });
      console.log(`   ${wk.week}주 차 채운 칸 ${wk.filled.length}: ${at.join(', ')}`);
    }
    for (const wk of weeks) if (wk.event) console.log(`   ${wk.week}주 차 ${wk.event.kind} ${wk.event.title} — ${wk.event.source}`);
  }
}
