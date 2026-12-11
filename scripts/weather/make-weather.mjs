/**
 * 지역 날씨 JSON 만들기 (담당: 최준원)
 * 기상청 지상(종관, ASOS) 시간자료 CSV → src/data/weather/{지역}.json
 *
 * 지금은 data/파주시 기상청 정보/ 의 파주(99) CSV만 있음. 다른 지역은 기상청 시간자료 API 활용신청 뒤
 * 같은 모양의 CSV를 받아 아래 REGIONS에 한 줄 더하면 됨.
 * 작기 구간: 봄 3/16부터, 가을 9/9부터 각 16주(112일), 1시간 간격. 비어 있는 시간은 앞뒤 값으로 채움.
 *
 * 실행: node scripts/weather/make-weather.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { TextDecoder } from 'node:util';

const ROOT = path.resolve(import.meta.dirname, '../..');
const REGIONS = [
  { id: 'paju', name: '경기 파주', stn: 99, dir: 'data/파주시 기상청 정보' },
];
const SEASONS = [
  { key: '2025_spring', start: '2025-03-16' },
  { key: '2025_autumn', start: '2025-09-09' },
];
const DAYS = 112;

function readCsv(file) {
  const text = new TextDecoder('euc-kr').decode(fs.readFileSync(file));
  const [head, ...rows] = text.trim().split(/\r?\n/);
  const cols = head.split(',');
  const at = (name) => cols.findIndex((c) => c.startsWith(name));
  const iT = at('일시'), iTemp = at('기온('), iHum = at('습도('), iSun = at('일사(');
  return rows.map((r) => {
    const c = r.split(',');
    const num = (i) => (c[i] === '' || c[i] === undefined ? null : Number(c[i]));
    return { t: c[iT], temp: num(iTemp), hum: num(iHum), solar: num(iSun) };
  });
}

function fill(arr) {
  const out = [...arr];
  for (let i = 0; i < out.length; i++) if (out[i] === null) {
    let j = i; while (j < out.length && out[j] === null) j++;
    const a = i > 0 ? out[i - 1] : out[j], b = j < out.length ? out[j] : a;
    for (let k = i; k < j; k++) out[k] = a === null || b === null ? 0 : +(a + (b - a) * (k - i + 1) / (j - i + 1)).toFixed(1);
    i = j;
  }
  return out;
}

for (const R of REGIONS) {
  const dir = path.join(ROOT, R.dir);
  const byTime = new Map();
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.csv'))) for (const row of readCsv(path.join(dir, f))) byTime.set(row.t, row);
  const series = {};
  for (const S of SEASONS) {
    const t0 = Date.parse(S.start + 'T00:00:00Z');
    const temp = [], humidity = [], solar = [];
    for (let h = 0; h < DAYS * 24; h++) {
      const d = new Date(t0 + h * 3600e3).toISOString();
      const row = byTime.get(d.slice(0, 10) + ' ' + d.slice(11, 16));
      temp.push(row?.temp ?? null); humidity.push(row?.hum ?? null);
      const hr = Number(d.slice(11, 13));
      solar.push(row ? (row.solar ?? (hr >= 7 && hr <= 18 ? null : 0)) : null);
    }
    series[S.key] = { start: S.start, temp: fill(temp), humidity: fill(humidity), solar: fill(solar) };
  }
  const out = { id: R.id, name: R.name, station: R.stn, source: `기상청 지상(종관, ASOS) 시간자료 · ${R.stn} ${R.name.split(' ').at(-1)}`, series };
  fs.writeFileSync(path.join(ROOT, 'src/data/weather', R.id + '.json'), JSON.stringify(out));
  console.log(R.id, Object.keys(series).map((k) => k + ':' + series[k].temp.length).join(' '));
}
