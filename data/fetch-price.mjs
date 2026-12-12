// 매출 계산에 쓸 토마토 kg당 가격(2025년 달마다)을 만든다.
//
//   npm run data:price
//
// 자료: 한국농수산식품유통공사_지역별 품목별 도·소매가격 (KAMIS, data.go.kr 15156062)
//   - 주소: apis.data.go.kr/B552845/perRegion/price
//   - 2026-12 확인: 날짜(cond[exmn_ymd::EQ])와 지역(cond[sgg_cd::EQ])을 같이 줘야 값이 온다.
//     하루씩 묻고, 품목은 받은 뒤 여기서 거른다(item_cd 225 = 토마토).
//   - 지역 1101 서울 (경기는 토마토 조사가 없음, 11-27 확인)
//   - 중도매(se_cd 02) 상품(grd_cd 04)의 kg당 환산 평균가(exmn_dd_cnvs_avg_prc)를 쓴다.
//   - 인증키: .env 의 DATA_GO_KR_SERVICE_KEY
//
// 정제: 조사가 없는 날(공휴일)은 빠짐 → 달마다 조사한 날의 평균·최저·최고·일수
// 결과: src/data/price.json   (앱은 이 JSON만 읽고, 인증키는 앱에 들어가지 않는다)
// 날씨가 2025년 실측이라 가격도 2025년으로 맞춘다. 한 번 받아 두면 다시 받을 필요 없음.

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src', 'data', 'price.json');

// ── 설정 ──────────────────────────────────────────────
const API = 'https://apis.data.go.kr/B552845/perRegion/price';
const YEAR = 2025;
const REGION = '1101'; // 서울
const ITEM = '225'; // 토마토
const SE = '02'; // 중도매
const GRADE = '04'; // 상품
const PARALLEL = 1; // 여러 개를 한꺼번에 물으면 429(요청 한도)가 나서 하나씩
const GAP_MS = 400;
// ─────────────────────────────────────────────────────

process.loadEnvFile(join(ROOT, '.env'));
const KEY = process.env.DATA_GO_KR_SERVICE_KEY;
if (!KEY) throw new Error('.env 에 DATA_GO_KR_SERVICE_KEY 가 없어요');

const ymd = (d) => d.toISOString().slice(0, 10).replaceAll('-', '');

async function day(date) {
  const u = new URL(API);
  u.searchParams.set('serviceKey', KEY);
  u.searchParams.set('returnType', 'json');
  u.searchParams.set('pageNo', '1');
  u.searchParams.set('numOfRows', '1000');
  u.searchParams.set('cond[sgg_cd::EQ]', REGION);
  u.searchParams.set('cond[exmn_ymd::EQ]', date);
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const res = await fetch(u);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const items = (await res.json()).response?.body?.items?.item ?? [];
      return items.filter((x) => x.item_cd === ITEM && x.se_cd === SE && x.grd_cd === GRADE);
    } catch (e) {
      if (attempt === 5) throw new Error(`${date}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
    }
  }
}

const dates = [];
// 하루 요청 한도가 작아서(12-09 약 70번 만에 429) 달마다 5·15·25일 3번만 묻는다.
// 그날이 주말이면 다음 평일로 미룸 → 1년 36번
for (let m = 0; m < 12; m++)
  for (const dd of [5, 15, 25]) {
    const d = new Date(Date.UTC(YEAR, m, dd));
    while (d.getUTCDay() % 6 === 0) d.setUTCDate(d.getUTCDate() + 1);
    dates.push(ymd(d));
  }

const rows = [];
for (let i = 0; i < dates.length; i += PARALLEL) {
  const part = await Promise.all(dates.slice(i, i + PARALLEL).map(day));
  for (const items of part) rows.push(...items);
  await new Promise((r) => setTimeout(r, GAP_MS));
  process.stdout.write(`\r${Math.min(i + PARALLEL, dates.length)}/${dates.length}일`);
}
console.log('');

const byMonth = new Map();
for (const r of rows) {
  const price = Number(r.exmn_dd_cnvs_avg_prc);
  if (!(price > 0)) continue;
  const m = Number(r.exmn_ymd.slice(4, 6));
  byMonth.set(m, [...(byMonth.get(m) ?? []), price]);
}
const months = [...byMonth.keys()].sort((a, b) => a - b).map((m) => {
  const v = byMonth.get(m);
  return {
    month: m,
    avg: Math.round(v.reduce((a, b) => a + b, 0) / v.length),
    min: Math.min(...v),
    max: Math.max(...v),
    days: v.length,
  };
});
if (months.length < 12) console.warn(`⚠ 가격이 있는 달이 ${months.length}개뿐이에요`);

const sample = rows[0];
writeFileSync(
  OUT,
  JSON.stringify(
    {
      source: 'KAMIS 지역별 품목별 도·소매가격 (data.go.kr 15156062)',
      region: sample?.sgg_nm ?? '서울',
      item: sample?.item_nm ?? '토마토',
      market: `${sample?.se_nm ?? '중도매'} · ${sample?.grd_nm ?? '상품'}`,
      unit: '원/kg',
      year: YEAR,
      fetchedAt: new Date().toISOString().slice(0, 10),
      months,
    },
    null,
    2,
  ) + '\n',
);
console.log(`저장: ${OUT}`);
for (const m of months) console.log(`${m.month}월 평균 ${m.avg.toLocaleString()}원/kg (${m.days}일, ${m.min.toLocaleString()}~${m.max.toLocaleString()})`);
