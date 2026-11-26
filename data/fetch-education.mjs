// 결과 화면 "진짜로 배워보기"에 쓸 교육·체험 데이터를 만든다.
//
//   npm run data:education
//
// 1) 교육·행사 일정: 농촌진흥청_농업과학기술정보서비스_지방농촌진흥기관 행사일정 (data.go.kr 15160057)
//    - 기능 두 개 (명세 swagger 기준)
//        /getCtrSffInfo  지방농촌진흥기관 코드 조회 (sidoName → 시도별 센터 목록)
//        /getInfo        행사일정 (eventYearMonth, pageNo, pageSize)
//    - 2026-11 확인: getInfo 의 atptCode·centerCode 조건은 무시되고 전국이 온다.
//      그래서 전국(약 900건)을 모두 받은 뒤 여기서 거른다.
//    - 끝나지 않은 행사만 남기고 파주 → 경기도 → 그 밖의 지역 순으로 정렬한다.
//    - 행사를 올리는 기관이 아직 적다 (2026-11 기준 함평·장흥 등 약 28곳, 경기도 0곳).
//    - 인증키: .env 의 DATA_GO_KR_SERVICE_KEY (Encoding·Decoding 키 모두 됨)
// 2) 체험마을: 한국농어촌공사_농촌체험휴양마을 체험프로그램 정보 (data.go.kr 15148474, CSV 파일)
//    - 포털에서 CSV를 내려받아 data/ 에 그대로 두면 된다 (파일 이름에 "체험휴양마을" 포함).
//    - 경기도 마을만 남기고 파주시 마을을 앞에 둔다.
//
// 결과: src/data/education.json  (모양은 README "데이터 형식" 참고)
// 앱은 이 JSON만 읽는다. 인증키는 앱에 들어가지 않는다.
// 발표 전(12/18)에 한 번 더 돌려 최신 일정으로 바꾼다.

import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src', 'data', 'education.json');

// ── 설정 ──────────────────────────────────────────────
const API = 'https://apis.data.go.kr/1390000/selectEventList';
const SIDO_NAME = '경기도'; // 센터 조회 시도명
const VILLAGE_SIDO = '경기'; // 체험마을 CSV 시도명은 줄임말 ("경기", "강원", "전남" …)
const HOME_KEYWORD = '파주'; // 이 이름이 들어간 센터·시군구를 맨 앞에 둔다
const PAGE_SIZE = 100;
const MAX_PAGES = 50; // 안전장치 (100건 × 50쪽)
// ─────────────────────────────────────────────────────

function loadKey() {
  try {
    process.loadEnvFile(join(ROOT, '.env'));
  } catch {
    // .env 가 없으면 아래에서 안내
  }
  let key = (process.env.DATA_GO_KR_SERVICE_KEY ?? '').trim();
  // Encoding 키(%2B 등)를 넣었으면 풀어 둔다. URL을 만들 때 다시 인코딩되므로 두 번 인코딩되는 것을 막음
  if (key.includes('%')) key = decodeURIComponent(key);
  return key;
}

async function call(op, params) {
  const url = new URL(API + op);
  url.searchParams.set('serviceKey', loadKey());
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const res = await fetch(url);
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`${op} 응답이 JSON이 아닙니다 (HTTP ${res.status}):\n${text.slice(0, 400)}`);
  }
  const err = json.OpenAPI_ServiceResponse?.cmmMsgHeader;
  if (err) throw new Error(`${op} 오류 ${err.returnReasonCode}: ${err.returnAuthMsg} (${err.errMsg})`);
  const { header, body } = json.response ?? {};
  if (header?.resultCode === '301') return { items: [], body }; // 요청 데이터 없음
  if (header?.resultCode !== '200') throw new Error(`${op} 오류 ${header?.resultCode}: ${header?.resultMsg}`);
  const item = body?.items?.item;
  return { items: Array.isArray(item) ? item : item ? [item] : [], body };
}

/** 경기도 센터 이름 목록 (getCtrSffInfo) */
async function sidoCenters() {
  const { items } = await call('/getCtrSffInfo', { sidoName: SIDO_NAME, pageNo: 1, pageSize: 100 });
  const names = new Set();
  for (const sido of items) for (const c of sido.centerList ?? []) names.add(c.centerName);
  return names;
}

function toDate(v) {
  if (!v) return null;
  const d = String(v).replace(/[^0-9]/g, '').slice(0, 8);
  return d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : null;
}

function toCount(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

async function buildEvents(today) {
  const centers = await sidoCenters();
  console.log(`  ${SIDO_NAME} 센터 ${centers.size}곳`);

  const raw = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { items, body } = await call('/getInfo', { pageNo: page, pageSize: PAGE_SIZE });
    raw.push(...items);
    if (page === 1) console.log(`  전국 행사 ${body?.totalCount ?? 0}건`);
    if (items.length < PAGE_SIZE) break;
  }

  const todayStr = today.toISOString().slice(0, 10);
  const seen = new Set();
  const events = [];
  for (const it of raw) {
    const title = it.eventNm?.trim();
    const start = toDate(it.eventBeginDe);
    if (!title || !start) continue;
    const end = toDate(it.eventEndDe) ?? start;
    if (end < todayStr) continue; // 이미 끝난 행사
    const id = it.eventEsntlNo ?? `${it.insttNm}-${title}-${start}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const center = it.insttNm?.trim() ?? '';
    events.push({
      id,
      center,
      region: center.includes(HOME_KEYWORD) ? 'paju' : centers.has(center) ? 'gyeonggi' : 'other',
      title,
      start,
      end,
      applyStart: toDate(it.pblancBeginDe),
      applyEnd: toDate(it.pblancEndDe),
      place: it.eventPlaceInfo?.trim() || null,
      capacity: toCount(it.reqstPlanCo),
    });
  }
  const order = { paju: 0, gyeonggi: 1, other: 2 };
  events.sort((a, b) => order[a.region] - order[b.region] || a.start.localeCompare(b.start));
  const count = (r) => events.filter((e) => e.region === r).length;
  console.log(`  끝나지 않은 행사 ${events.length}건 (파주 ${count('paju')}, ${SIDO_NAME} ${count('gyeonggi')}, 그 밖 ${count('other')})`);
  return events;
}

// ── 체험마을 CSV ──
function decode(buf) {
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  try {
    return utf8.decode(buf).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('euc-kr').decode(buf); // 공공데이터 CSV는 대부분 CP949
  }
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

function buildVillages() {
  const dataDir = join(ROOT, 'data');
  const file = readdirSync(dataDir).find((f) => f.endsWith('.csv') && f.includes('체험휴양마을'));
  if (!file) {
    console.warn('  ! data/ 에 체험휴양마을 CSV가 없습니다 (data.go.kr 15148474에서 내려받기).');
    return null;
  }
  const [header, ...rows] = parseCsv(decode(readFileSync(join(dataDir, file))));
  const col = (name) => header.findIndex((h) => h.replace(/\s/g, '') === name.replace(/\s/g, ''));
  const idx = {
    village: col('마을명'),
    program: col('체험명'),
    detail: col('체험 상세 정보'),
    sido: col('시도명'),
    sigungu: col('시군구명'),
  };
  const missing = Object.entries(idx).filter(([, i]) => i < 0).map(([k]) => k);
  if (missing.length) {
    throw new Error(`${file}: 칸을 찾지 못함 (${missing.join(', ')}). 헤더: ${header.join(', ')}`);
  }
  const villages = rows
    .map((r) => ({
      village: r[idx.village]?.trim() ?? '',
      program: r[idx.program]?.trim() ?? '',
      detail: r[idx.detail]?.trim() ?? '',
      sido: r[idx.sido]?.trim() ?? '',
      sigungu: r[idx.sigungu]?.trim() ?? '',
    }))
    .filter((v) => v.village && v.sido.startsWith(VILLAGE_SIDO));
  const home = (v) => (v.sigungu.includes(HOME_KEYWORD) ? 0 : 1);
  villages.sort((a, b) => home(a) - home(b) || a.sigungu.localeCompare(b.sigungu, 'ko'));
  const paju = villages.filter((v) => v.sigungu.includes(HOME_KEYWORD)).length;
  console.log(`  ${file}: ${SIDO_NAME} ${villages.length}건 (파주 ${paju})`);
  return { file, villages };
}

// ── 실행 ──
const today = new Date();
const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : null;

console.log('교육·행사 일정 (농촌진흥청)');
let events;
let eventsUpdatedAt;
if (!loadKey()) {
  console.warn('  ! .env 에 DATA_GO_KR_SERVICE_KEY 가 없어 행사일정은 건너뜁니다 (이전 값 유지).');
  events = prev?.events ?? [];
  eventsUpdatedAt = prev?.eventsUpdatedAt ?? null;
} else {
  events = await buildEvents(today);
  eventsUpdatedAt = today.toISOString().slice(0, 10);
}

console.log('체험마을 (한국농어촌공사)');
const v = buildVillages();

const out = {
  eventsUpdatedAt,
  events,
  villages: v?.villages ?? prev?.villages ?? [],
  sources: [
    '농촌진흥청_농업과학기술정보서비스_지방농촌진흥기관 행사일정 (공공데이터포털 15160057)',
    '한국농어촌공사_농촌체험휴양마을 체험프로그램 정보 (공공데이터포털 15148474)',
  ],
};
writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n');
console.log(`→ ${OUT.replace(ROOT, '.')} (행사 ${out.events.length}, 체험마을 ${out.villages.length})`);
