/**
 * 대표 농가 1시간 데이터 JSON 만들기 (담당: 박서우)
 * 농촌진흥청 스마트팜 현장 농가 데이터(완숙토마토) 환경 CSV → src/data/farms/{지역}.json
 *
 * 대표 농가 고르기(12/13~14 결정, 근거 docs·README "데이터 형식"):
 * - 품질 기준: 60일↑, 온실 안 온도 90%↑·바깥 온도 80%↑ 채움 → 완숙토마토 113작기 중 81작기
 * - 모든 지역이 같은 여름(2023)·같은 겨울(23~24)을 겪도록 2023-07 ~ 2024-06 무렵으로 맞춤
 *   (광주는 1년 두 작기: 2023 하반기 + 2024 상반기. 철원은 봄~가을 한 작기, 겨울은 휴작)
 * - 농가 번호는 해마다 새로 매겨지므로 항상 "연도 + 번호"로 부름
 *
 * 빈 칸 처리 (12-14 결정, 채우거나 빌린 구간은 JSON estimated[]에 남김):
 *  ① 이웃 농가 기록으로 대체(borrow): 계산에 꼭 필요한 값만. 철원 습도 3/27~5/3(습도 센서 설치 전) ← 평창 2023 12번 농가 같은 시각
 *  ② 센서가 통째로 꺼진 긴 구간(weekFill): 김제 2024-04-09~15
 *     바깥 = 기상청 전주(146) 관측 + 이 농장과 기상청의 시각별 평균 차이(앞뒤 14일) / 일사 = 전주 × 농장÷기상청 비율
 *     온실 안 = 앞 7일·뒤 7일 같은 시각 평균 + β × (바깥 − 앞뒤 평균 바깥) (β: 앞뒤 3주 기록으로 구한 바깥 변화에 안 온도가 따라가는 정도, 시간대별)
 *  ②' 정식 뒤 환경 기록이 시작되기 전(preRecord): 김제 2023-08-04~21
 *     바깥 = 전주 관측 + 시각별 평균 차이(기록 첫 28일), 온실 안 온도 = 바깥 + 시각별 안팎 차이(기록 첫 14일), 습도·CO2 = 기록 첫 14일 시각별 평균
 *  ③ 24시간 이하 빈 칸: 앞뒤 직선 + 이웃 날(하루 전·후) 같은 시각의 오르내림 모양 (파주 정제 fillGaps와 같은 방식)
 *  작기 사이 휴작 기간은 채우지 않고 null. CO2는 화면 표시용이라 빌리지 않음(철원은 기록 없음 → null)
 * 기상청 비교·보정 (12-14, 기상청 ASOS 시간자료, 가까운 관측소: 광주←이천 203, 사천←진주 192, 김제←전주 146, 철원 95):
 *  - 모든 농가: 바깥 센서와 기상청의 평균 차이·평균 절대 오차·상관을 weather.check에 남김(보정 전·후)
 *  - 광주 일사(12-15): 농장 센서가 기상청과 맞지 않아(2024-01 하루 평균 24.5MJ, 수원 대비 달마다 1.1~2.5배, 상관 0.77)
 *    이천엔 일사 관측이 없어 가장 가까운 일사 관측소 수원(119) 값으로 바꿈. 같은 거리의 김제–전주 상관 0.99 → 거리 영향은 작음
 *  - 광주 기온: 낮에만 기상청보다 최대 +3.9℃ → 햇빛에 데워진 센서로 봄. 농장 기온 − b × 수원 일사(b는 이천 기상청과 차이를 일사로 회귀)
 *  - 사천: 농장 일사가 진주의 약 0.67배로 매달 비슷 → 센서 그늘·오염으로 봄. 농장 일사 ÷ 비율 (시각 모양은 농장 그대로)
 *  - 사천 밤 +1~3℃(겨울에 큼)·김제 −0.9℃는 해안·도심 차이로 볼 수 있어 고치지 않음(농장 자리의 실제 기온)
 * 단위: 온도 ℃, 습도 %, CO2 ppm, 일사 MJ/㎡(1시간 합, 원본 W/㎡ × 0.0036 — 기상청 날씨 JSON과 같은 단위)
 *
 * 실행: npm run data:farms
 */
import fs from 'node:fs';
import path from 'node:path';
import { TextDecoder } from 'node:util';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, 'data/농촌진흥청_스마트팜 현장 농가 데이터');
const OUT = path.join(ROOT, 'src/data/farms');
const ENV = {
  2023: '2023/1.환경/2023_환경_통합v1.csv',
  2024: '2024/1.환경/2024_환경_통합_딸기,방울토마토,완숙토마토,파프리카.csv',
};
const SOURCE = '농촌진흥청 스마트팜 현장 농가 데이터 (완숙토마토, 환경 1시간)';
const WX = path.join(ROOT, 'data/농촌진흥청_스마트팜 현장 농가_기상청 정보');
const WX_SOURCE = '기상청 지상관측(ASOS) 시간자료 (기상자료개방포털)';

/**
 * 대표 농가. crops의 from~to = 정식(또는 환경 기록 시작) ~ 환경 기록 끝.
 * 면적은 원본 단위 평(3.3㎡), 재식밀도는 주/평 (설명서). 출하 kg는 검증용
 */
const FARMS = [
  {
    id: 'gwangju', name: '경기 광주', pattern: '1년 두 작기 (7월 정식 하반기 + 1월 정식 상반기)',
    reason: '같은 여름·겨울(23~24)로 맞추려 2023 하반기 + 2024 상반기. 두 기록 모두 350평이라 같은 농가일 수 있으나 번호가 해마다 바뀌어 확인 불가',
    crops: [
      { label: '하반기', dataYear: 2023, sigun: '광주', farm: '2', sakgi: '2', plant: '2023-07-15', from: '2023-07-15', to: '2023-12-05',
        house: '비닐 연동', areaPyeong: 350, density: 8.6 },
      { label: '상반기', dataYear: 2024, sigun: '광주', farm: '2', sakgi: '1', plant: '2024-01-16', from: '2024-01-16', to: '2024-07-03',
        house: '비닐 연동', areaPyeong: 350, density: 9 },
    ],
    asos: { dir: '이천(광주 대체)', station: '이천', stationId: 203, solar: false },
    // 12-15: 농장 일사 센서가 기상청과 맞지 않음(2024-01 하루 평균 24.5MJ — 맑은 날만 이어져도 나올 수 없는 값,
    // 수원 대비 달마다 1.1~2.5배, 하루 상관 0.77). 같은 거리의 김제–전주는 상관 0.99라 거리 탓이 아님
    // → 일사를 관측하는 가장 가까운 관측소 수원(119) 값으로 바꿈
    solarFrom: { dir: '수원(광주 대체)', station: '수원', stationId: 119 },
    radiationFix: true,
  },
  {
    id: 'sacheon', name: '경남 사천', pattern: '1년 한 작기 (여름~가을 정식, 이듬해 여름까지 장기재배)',
    reason: '평당 출하량 66.5kg이 사천 작기 11개 중간값(63.9kg)에 가장 가까움. 정식일부터 기록 100%',
    crops: [
      { label: '장기재배', dataYear: 2023, sigun: '사천', farm: '31', sakgi: '1', plant: '2023-07-31', from: '2023-07-31', to: '2024-06-25',
        house: '비닐 연동', areaPyeong: 1000, density: 8, shipKg: 66542 },
    ],
    asos: { dir: '진주(사천 대체)', station: '진주', stationId: 192, solar: true },
    solarScale: true,
  },
  {
    id: 'gimje', name: '전북 김제', pattern: '1년 한 작기 (여름~가을 정식, 이듬해 여름까지 장기재배)',
    reason: '김제에서 환경·출하 기록이 모두 온전한 유일한 작기. 사천 31번과 같은 해·거의 같은 정식일(8/4). 정식 뒤 18일은 환경 기록 없음',
    crops: [
      { label: '장기재배', dataYear: 2023, sigun: '김제', farm: '18', sakgi: '1', plant: '2023-08-04', from: '2023-08-04', recordFrom: '2023-08-22', to: '2024-07-15',
        house: '비닐 연동', areaPyeong: 3350, density: 8.96, shipKg: 335032 },
    ],
    weekFill: [{ from: '2024-04-09', to: '2024-04-15', why: '농장 센서(안·바깥) 모두 꺼짐' }],
    asos: { dir: '전주(김제 대체)', station: '전주', stationId: 146, solar: true },
  },
  {
    id: 'cheorwon', name: '강원 철원', pattern: '봄~가을 한 작기, 겨울 휴작',
    reason: '평창은 13작기 중 11작기에 바깥 센서가 없어 철원으로. 2024년(기록적 폭염)보다 보통 해에 가까운 2023년. 출하 기록 없음',
    crops: [
      { label: '봄~가을', dataYear: 2023, sigun: '철원', farm: '9', sakgi: '1', plant: '2023-03-27', from: '2023-03-27', to: '2023-12-05',
        lastHour: 15, house: '비닐 연동', areaPyeong: 1000, density: 7.3 },
    ],
    borrow: [{ field: 'hum', from: '2023-03-27', to: '2023-05-03', donor: { dataYear: 2023, sigun: '평창', farm: '12', sakgi: '1' },
      why: '습도 센서 설치 전으로 보임(온도는 있음)', donorName: '평창 2023 12번 농가(강원 봄~가을 비닐 연동)' }],
    asos: { dir: '철원', station: '철원', stationId: 95, solar: true },
  },
];

const TIME = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})\D+(\d{1,2}):(\d{2})/;
const H = 3600e3;

function decode(buf) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('euc-kr').decode(buf);
  }
}

/** "광주시" → "광주" (재배정보 표와 환경 표의 표기가 다름) */
const sg = (v) => { v = v.trim(); return v.length > 2 && /[시군]$/.test(v) ? v.slice(0, -1) : v; };
const num = (v, lo, hi) => { if (v === undefined || v === '') return null; const x = Number(v); return Number.isFinite(x) && x > lo && x < hi ? x : null; };

/** 연도 파일 하나에서 필요한 농가 줄만 시각 → 값으로 모음 */
function readEnv(year, wanted) {
  const text = decode(fs.readFileSync(path.join(DATA, ENV[year])));
  const lines = text.split(/\r?\n/);
  const cols = lines[0].split(',');
  // 연도마다 머리글 표기가 조금씩 다름 (예: "잔존 이산화탄소(CO2)" / "잔존CO2") → 띄어쓰기 빼고 비교
  const norm = (s) => s.replace(/\s/g, '').replace('잔존이산화탄소(CO2)', '잔존CO2');
  const at = (n) => cols.findIndex((c) => norm(c) === norm(n));
  const I = { sigun: at('시군'), crop: at('품목'), sakgi: at('작기'), farm: at('농가명'), time: at('측정시간'),
    tOut: at('온도_외부'), solar: at('일사량_외부'), tIn: at('온도_내부'), hum: at('상대습도_내부'), co2: at('잔존CO2') };
  const maps = new Map(wanted.map((w) => [w.key, new Map()]));
  for (let i = 1; i < lines.length; i++) {
    const c = lines[i].split(',');
    if (c[I.crop] !== '완숙토마토') continue;
    const key = `${sg(c[I.sigun])}|${c[I.farm].trim().replace(/^0+/, '')}|${c[I.sakgi].trim()}`;
    const m = maps.get(key);
    if (!m) continue;
    const t = TIME.exec(c[I.time].trim());
    if (!t) continue;
    const ms = Date.UTC(+t[1], +t[2] - 1, +t[3], +t[4]);
    if (m.has(ms)) continue; // 같은 시각이 두 번이면 앞의 것
    m.set(ms, {
      tIn: num(c[I.tIn], -20, 60), hum: num(c[I.hum], 0, 100.5), co2: num(c[I.co2], 100, 5000),
      tOut: num(c[I.tOut], -35, 45), solar: num(c[I.solar], -1, 1500),
    });
  }
  return maps;
}

const FIELD_NAME = { tIn: 'inside.temp', hum: 'inside.humidity', co2: 'inside.co2', tOut: 'outside.temp', solar: 'outside.solar' };
const DIGITS = { tIn: 1, hum: 1, co2: 0, tOut: 1, solar: 2 };
const LIMIT = { tIn: [-20, 60], hum: [0, 100], co2: [100, 5000], tOut: [-35, 45], solar: [0, 5] };
const fix = (k, v) => { const [lo, hi] = LIMIT[k]; return +Math.min(hi, Math.max(lo, v)).toFixed(DIGITS[k]); };

const dayMs = (d) => Date.parse(d + 'T00:00:00Z');
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const isoH = (ms) => new Date(ms).toISOString().slice(0, 13);
const cropEnd = (c) => dayMs(c.to) + (c.lastHour ?? 23) * H;

/** null 구간 [i, j) 목록 */
function nullRuns(arr, from = 0, to = arr.length) {
  const runs = [];
  for (let i = from; i < to; i++) {
    if (arr[i] !== null) continue;
    let j = i; while (j < to && arr[j] === null) j++;
    runs.push([i, j]); i = j;
  }
  return runs;
}

/**
 * ③ 24시간 이하 빈 칸: 앞뒤 직선 + 이웃 날(하루 전·후) 같은 시각의 오르내림 모양.
 * 이웃 날 같은 구간도 비어 있으면 직선만. 채운 구간 [i, j) 목록을 돌려줌
 */
function fillShort(k, arr, maxGap = 24) {
  const orig = [...arr];
  const done = [];
  for (const [i, j] of nullRuns(orig)) {
    const p = i - 1, n = j;
    if (p < 0 || n >= orig.length || j - i > maxGap) continue;
    const a = orig[p], b = orig[n];
    const shapes = [];
    for (const d of [-24, 24]) {
      if (p + d < 0 || n + d >= orig.length) continue;
      const seg = [];
      for (let q = p + d; q <= n + d; q++) seg.push(orig[q]);
      if (seg.some((v) => v === null)) continue;
      const na = seg[0], nb = seg.at(-1);
      shapes.push(seg.map((v, q) => v - (na + ((nb - na) * q) / (n - p))));
    }
    for (let q = i; q < j; q++) {
      const lin = a + ((b - a) * (q - p)) / (n - p);
      const dev = shapes.length ? shapes.reduce((s, sh) => s + sh[q - p], 0) / shapes.length : 0;
      arr[q] = fix(k, lin + dev);
    }
    done.push([i, j]);
  }
  return done;
}

/** 기상청 ASOS 시간자료 CSV(폴더 안 모든 파일) → 시각 → { t 기온, s 일사 MJ/㎡ } */
function readAsos(dir, hasSolar) {
  const m = new Map();
  for (const f of fs.readdirSync(path.join(WX, dir)).filter((f) => f.endsWith('.csv'))) {
    const lines = decode(fs.readFileSync(path.join(WX, dir, f))).split(/\r?\n/).filter(Boolean);
    const cols = lines[0].split(',');
    const ti = cols.indexOf('기온(°C)'), si = cols.indexOf('일사(MJ/m2)');
    for (const l of lines.slice(1)) {
      const c = l.split(',');
      const t = TIME.exec(c[2]);
      if (!t) continue;
      const ms = Date.UTC(+t[1], +t[2] - 1, +t[3], +t[4]);
      // 일사는 해가 없으면 빈 칸 → 0
      m.set(ms, { t: c[ti] === '' ? null : +c[ti], s: hasSolar ? (c[si] === '' ? 0 : +c[si]) : null });
    }
  }
  return m;
}

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
function corr(xs, ys) {
  const n = xs.length, mx = mean(xs), my = mean(ys);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  return sxy / Math.sqrt(sxx * syy);
}
const r2 = (v) => (v === null ? null : Math.round(v * 100) / 100);
const r3 = (v) => (v === null ? null : Math.round(v * 1000) / 1000);

/** 농장 바깥 센서 vs 기상청: 기온 평균 차이(농장 − 기상청)·평균 절대 오차·상관, 일사 하루 합 비율·상관 */
function checkWeather(tOut, solar, wxAt) {
  const f = [], w = [];
  for (let h = 0; h < tOut.length; h++) { const a = wxAt(h); if (tOut[h] !== null && a?.t != null) { f.push(tOut[h]); w.push(a.t); } }
  const out = {
    hours: f.length,
    tempBias: r2(mean(f.map((v, i) => v - w[i]))),
    tempMae: r2(mean(f.map((v, i) => Math.abs(v - w[i])))),
    tempR: r3(corr(f, w)),
    solarRatio: null, solarR: null, solarDays: 0,
  };
  const df = [], dw = [];
  for (let d = 0; d * 24 + 23 < solar.length; d++) {
    let sf = 0, sw = 0, ok = true;
    for (let h = d * 24; h < d * 24 + 24; h++) { const a = wxAt(h); if (solar[h] === null || a?.s == null) { ok = false; break; } sf += solar[h]; sw += a.s; }
    if (ok) { df.push(sf); dw.push(sw); }
  }
  if (df.length) Object.assign(out, { solarRatio: r2(mean(df) / mean(dw)), solarR: r3(corr(df, dw)), solarDays: df.length });
  return out;
}

fs.mkdirSync(OUT, { recursive: true });
const wantedByYear = {};
const want = (y, w) => { w.key = `${w.sigun}|${w.farm}|${w.sakgi}`; (wantedByYear[y] ??= []).push(w); };
for (const F of FARMS) {
  for (const c of F.crops) want(c.dataYear, c);
  for (const b of F.borrow ?? []) want(b.donor.dataYear, b.donor);
}
const env = {};
for (const y of Object.keys(wantedByYear)) {
  const maps = readEnv(y, wantedByYear[y]);
  for (const c of wantedByYear[y]) env[`${y}|${c.key}`] = maps.get(c.key);
}

for (const F of FARMS) {
  const start = dayMs(F.crops[0].from);
  const end = cropEnd(F.crops.at(-1));
  const n = Math.round((end - start) / H) + 1;
  const hourOf = (ms) => Math.round((ms - start) / H);
  const s = { tIn: [], hum: [], co2: [], tOut: [], solar: [] };
  for (let h = 0; h < n; h++) {
    const ms = start + h * H;
    const crop = F.crops.find((c) => ms >= dayMs(c.from) && ms <= cropEnd(c));
    const row = crop ? env[`${crop.dataYear}|${crop.key}`]?.get(ms) : undefined;
    s.tIn.push(row?.tIn ?? null); s.hum.push(row?.hum ?? null); s.co2.push(row?.co2 ?? null);
    s.tOut.push(row?.tOut ?? null);
    s.solar.push(row?.solar == null ? null : fix('solar', Math.max(0, row.solar) * 0.0036));
  }
  const estimated = [];
  const note = (k, i, j, method, why) =>
    estimated.push({ field: FIELD_NAME[k], from: isoH(start + i * H), to: isoH(start + (j - 1) * H), hours: j - i, method, why });

  // ① 이웃 농가 기록으로 대체
  for (const b of F.borrow ?? []) {
    const donor = env[`${b.donor.dataYear}|${b.donor.key}`];
    const i0 = hourOf(dayMs(b.from)), j0 = hourOf(dayMs(b.to) + 23 * H) + 1;
    for (const [i, j] of nullRuns(s[b.field], i0, j0)) {
      let got = 0;
      for (let h = i; h < j; h++) {
        const v = donor?.get(start + h * H)?.[b.field];
        if (v != null) { s[b.field][h] = fix(b.field, v); got++; }
      }
      if (got) note(b.field, i, j, 'borrow', `${b.why} → ${b.donorName} 같은 시각 기록`);
    }
  }
  // 기상청 비교와 보정 (보정 전 실측 칸만 비교)
  const wx = readAsos(F.asos.dir, F.asos.solar);
  const wxAt = (h) => wx.get(start + h * H);
  const before = checkWeather(s.tOut, s.solar, wxAt);
  const corrections = [];
  let solarFrom;
  if (F.solarFrom) {
    // 농장 일사를 다른 관측소 일사로 바꿈 (작기 기간만, 휴작은 그대로 null). 바꾸기 전 농장 센서와 비교한 값을 남김
    const sw = readAsos(F.solarFrom.dir, true);
    const swAt = (h) => sw.get(start + h * H);
    solarFrom = { station: F.solarFrom.station, stationId: F.solarFrom.stationId, check: checkWeather(s.tOut, s.solar, swAt) };
    const ratio = solarFrom.check.solarRatio, r = solarFrom.check.solarR;
    const why = `농장 일사 센서가 기상청과 맞지 않음(하루 합 ${F.solarFrom.station}의 ${ratio}배, 달마다 1.1~2.5배로 들쭉날쭉, 상관 ${r}) → ${F.solarFrom.station} 기상청(${F.solarFrom.stationId}) 일사 그대로`;
    for (const c of F.crops) {
      const i = hourOf(dayMs(c.from)), j = hourOf(cropEnd(c)) + 1;
      for (let h = i; h < j; h++) { const a = swAt(h); s.solar[h] = a?.s == null ? null : fix('solar', a.s); }
      note('solar', i, j, 'asos', why);
    }
    corrections.push({ field: 'outside.solar', method: 'replace', factor: 1, why });
  }
  if (F.radiationFix) {
    // 농장 − 기상청 = a + b × 일사 → 햇빛에 데워진 몫 b × 일사를 뺌 (광주는 위에서 바꾼 수원 일사로 구함)
    const xs = [], ys = [];
    for (let h = 0; h < n; h++) { const a = wxAt(h); if (s.tOut[h] !== null && s.solar[h] !== null && a?.t != null) { xs.push(s.solar[h]); ys.push(s.tOut[h] - a.t); } }
    const mx = mean(xs), my = mean(ys);
    let sxy = 0, sxx = 0;
    for (let i = 0; i < xs.length; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
    const b = sxy / sxx;
    for (let h = 0; h < n; h++) if (s.tOut[h] !== null && s.solar[h] !== null) s.tOut[h] = fix('tOut', s.tOut[h] - b * s.solar[h]);
    corrections.push({ field: 'outside.temp', method: 'radiation', factor: r2(b),
      why: `낮에만 ${F.asos.station} 기상청보다 최대 +3.9℃ 높아 햇빛에 데워진 센서로 봄 → 농장 기온 − ${r2(b)} × ${F.solarFrom ? F.solarFrom.station + ' 기상청' : '농장'} 일사(MJ/㎡)` });
  }
  if (F.solarScale) {
    const ratio = before.solarRatio;
    for (let h = 0; h < n; h++) if (s.solar[h] !== null) s.solar[h] = fix('solar', s.solar[h] / ratio);
    corrections.push({ field: 'outside.solar', method: 'scale', factor: r2(1 / ratio),
      why: `농장 일사 하루 합이 ${F.asos.station} 기상청의 ${ratio}배로 매달 비슷(0.5~0.75) → 센서 그늘·오염으로 봄. 농장 값 ÷ ${ratio} (시각 모양은 농장 그대로)` });
  }
  const after = checkWeather(s.tOut, s.solar, wxAt);

  /** 기상청 관측 + 농장과의 시각별 평균 차이(기온)·비율(일사), 차이는 ref 구간의 실측 칸으로 구함 */
  const asosModel = (refFrom, refTo, skip = () => false) => {
    const dT = Array.from({ length: 24 }, () => []);
    let sf = 0, sw = 0;
    for (let h = Math.max(0, refFrom); h < Math.min(n, refTo); h++) {
      if (skip(h)) continue;
      const a = wxAt(h);
      if (a?.t != null && s.tOut[h] !== null) dT[h % 24].push(s.tOut[h] - a.t);
      if (a?.s != null && s.solar[h] !== null) { sf += s.solar[h]; sw += a.s; }
    }
    const bias = dT.map((v) => mean(v) ?? 0);
    const ratio = sw > 0 ? sf / sw : null;
    return {
      // 기상청 파일 첫 칸이 01시라 00시가 없으면 다음 시각 값
      temp: (h) => { const a = wxAt(h)?.t != null ? wxAt(h) : wxAt(h + 1); return a?.t == null ? null : fix('tOut', a.t + bias[h % 24]); },
      solar: (h) => { const a = wxAt(h)?.s != null ? wxAt(h) : wxAt(h + 1); return ratio === null || a?.s == null ? null : fix('solar', a.s * ratio); },
      why: `${F.asos.station} 기상청(${F.asos.stationId}) 관측 + 이 농장과의 시각별 평균 차이${ratio === null ? '' : `, 일사 × ${r2(ratio)}`}`,
    };
  };

  // ②' 정식 뒤 환경 기록이 시작되기 전
  for (const c of F.crops) {
    if (!c.recordFrom) continue;
    const i = hourOf(dayMs(c.from)), j = hourOf(dayMs(c.recordFrom));
    const m = asosModel(j, j + 28 * 24);
    for (let h = i; h < j; h++) { s.tOut[h] = m.temp(h); s.solar[h] = m.solar(h); }
    note('tOut', i, j, 'asos', `정식 뒤 환경 기록 시작 전 → ${m.why}(기록 첫 28일)`);
    note('solar', i, j, 'asos', `정식 뒤 환경 기록 시작 전 → ${m.why}(기록 첫 28일)`);
    const off = Array.from({ length: 24 }, () => []), hum = Array.from({ length: 24 }, () => []), co2 = Array.from({ length: 24 }, () => []);
    for (let h = j; h < j + 14 * 24; h++) {
      if (s.tIn[h] !== null && s.tOut[h] !== null) off[h % 24].push(s.tIn[h] - s.tOut[h]);
      if (s.hum[h] !== null) hum[h % 24].push(s.hum[h]);
      if (s.co2[h] !== null) co2[h % 24].push(s.co2[h]);
    }
    for (let h = i; h < j; h++) {
      const k = h % 24;
      s.tIn[h] = s.tOut[h] === null ? null : fix('tIn', s.tOut[h] + mean(off[k]));
      s.hum[h] = fix('hum', mean(hum[k]));
      s.co2[h] = fix('co2', mean(co2[k]));
    }
    note('tIn', i, j, 'outsideModel', '정식 뒤 환경 기록 시작 전 → 바깥 + 시각별 안팎 평균 차이(기록 첫 14일)');
    note('hum', i, j, 'hourMean', '정식 뒤 환경 기록 시작 전 → 기록 첫 14일 시각별 평균');
    note('co2', i, j, 'hourMean', '정식 뒤 환경 기록 시작 전 → 기록 첫 14일 시각별 평균');
  }

  // ② 센서가 통째로 꺼진 긴 구간: 앞 7일·뒤 7일 같은 시각 평균 (바깥은 기상청, 안 온도는 바깥 변화를 반영)
  for (const w of F.weekFill ?? []) {
    const i0 = hourOf(dayMs(w.from)), j0 = hourOf(dayMs(w.to) + 23 * H) + 1;
    for (const k of Object.keys(s)) {
      const orig = [...s[k]];
      const runs = nullRuns(orig, i0, j0);
      for (const [i, j] of runs) {
        for (let h = i; h < j; h++) {
          const vals = [];
          for (let d = 1; d <= 7; d++) for (const q of [h - 24 * d, h + 24 * d]) {
            if (q < 0 || q >= n || (q >= i0 && q < j0)) continue;
            if (orig[q] !== null) vals.push(orig[q]);
          }
          if (vals.length) s[k][h] = fix(k, vals.reduce((a, v) => a + v, 0) / vals.length);
        }
        note(k, i, j, 'weekFill', `${w.why} → 앞 7일·뒤 7일 같은 시각 평균`);
      }
    }
    // 바깥을 기상청으로 바꾸고, 안 온도에 바깥 변화의 β배를 더함
    const inGap = (h) => h >= i0 && h < j0;
    const m = asosModel(i0 - 14 * 24, j0 + 14 * 24, inGap);
    const outMean = s.tOut.slice(i0, j0);
    for (let h = i0; h < j0; h++) { const t = m.temp(h); if (t !== null) s.tOut[h] = t; const v = m.solar(h); if (v !== null) s.solar[h] = v; }
    // β: 앞뒤 3주(빈 주 빼고) 시간대별로 (안 − 시각 평균) ÷ (바깥 − 시각 평균) 회귀
    const lo = Math.max(0, i0 - 21 * 24), hi = Math.min(n, j0 + 21 * 24);
    const mi = Array(24).fill(0), mo = Array(24).fill(0), c = Array(24).fill(0);
    for (let h = lo; h < hi; h++) if (!inGap(h) && s.tIn[h] !== null && s.tOut[h] !== null) { mi[h % 24] += s.tIn[h]; mo[h % 24] += s.tOut[h]; c[h % 24]++; }
    const parts = [[0, 7], [7, 19], [19, 24]];
    const beta = parts.map(([a, b]) => {
      const xs = [], ys = [];
      for (let h = lo; h < hi; h++) {
        const k = h % 24;
        if (inGap(h) || k < a || k >= b || s.tIn[h] === null || s.tOut[h] === null) continue;
        xs.push(s.tOut[h] - mo[k] / c[k]); ys.push(s.tIn[h] - mi[k] / c[k]);
      }
      const mx = mean(xs), my = mean(ys);
      let sxy = 0, sxx = 0;
      for (let q = 0; q < xs.length; q++) { sxy += (xs[q] - mx) * (ys[q] - my); sxx += (xs[q] - mx) ** 2; }
      return Math.max(0, sxy / sxx);
    });
    for (let h = i0; h < j0; h++) {
      const k = h % 24, p = parts.findIndex(([a, b]) => k >= a && k < b);
      s.tIn[h] = fix('tIn', s.tIn[h] + beta[p] * (s.tOut[h] - outMean[h - i0]));
    }
    for (const e of estimated) {
      if (e.method !== 'weekFill' || e.from !== isoH(start + i0 * H)) continue;
      if (e.field === 'outside.temp' || e.field === 'outside.solar') { e.method = 'asos'; e.why = `${w.why} → ${m.why}(앞뒤 14일)`; }
      if (e.field === 'inside.temp') e.why += ` + 바깥 변화 × ${beta.map(r2).join('/')}(0~7시/7~19시/19~24시, 앞뒤 3주 기록으로 구함)`;
    }
  }
  // ③ 24시간 이하 빈 칸
  for (const k of Object.keys(s)) for (const [i, j] of fillShort(k, s[k])) note(k, i, j, 'interpolate', '짧은 빈 칸 → 앞뒤 직선 + 이웃 날 같은 시각 모양');

  const filled = {}, missing = {};
  for (const k of Object.keys(s)) {
    filled[FIELD_NAME[k]] = estimated.filter((e) => e.field === FIELD_NAME[k]).reduce((a, e) => a + e.hours, 0);
    missing[FIELD_NAME[k]] = s[k].filter((v) => v === null).length;
  }
  // 이 농가의 밤 난방 온도(추정): 바깥이 0℃ 이하인 새벽 0~4시 온실 안 온도의 중간값
  const cold = [];
  for (let h = 0; h < n; h++) if (h % 24 < 5 && s.tOut[h] !== null && s.tIn[h] !== null && s.tOut[h] <= 0) cold.push(s.tIn[h]);
  cold.sort((a, b) => a - b);
  const nightHeatSet = cold.length >= 30 ? cold[cold.length >> 1] : null;
  const out = {
    id: F.id, name: F.name, source: SOURCE, pattern: F.pattern, reason: F.reason,
    start: iso(start), hours: n,
    crops: F.crops.map(({ key, dataYear, sigun, farm, sakgi, lastHour, recordFrom, ...c }) => ({
      ...c, record: `${dataYear}년 데이터 ${sigun} ${farm}번 농가 ${sakgi}작기`,
      hourFrom: hourOf(dayMs(c.from)), hourTo: hourOf(dayMs(c.to) + (lastHour ?? 23) * H),
    })),
    ...(F.crops.some((c) => c.recordFrom) ? { recordFrom: F.crops.find((c) => c.recordFrom).recordFrom } : {}),
    filled, missing, estimated, nightHeatSet, nightHeatSetHours: cold.length,
    weather: { station: F.asos.station, stationId: F.asos.stationId, source: WX_SOURCE, solar: F.asos.solar, before, after, corrections,
      ...(solarFrom ? { solarFrom } : {}) },
    inside: { temp: s.tIn, humidity: s.hum, co2: s.co2 },
    outside: { temp: s.tOut, solar: s.solar },
  };
  fs.writeFileSync(path.join(OUT, F.id + '.json'), JSON.stringify(out));
  console.log(F.id, out.start, `${n}시간`, '추정', JSON.stringify(filled), '빈 칸', JSON.stringify(missing), '밤 난방 추정', nightHeatSet);
  console.log('  기상청 비교 전', JSON.stringify(before), '\n  후', JSON.stringify(after), corrections.map((c) => c.method + ' ' + c.factor).join(', '));
}
