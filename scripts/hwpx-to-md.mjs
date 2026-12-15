// docs/ 아래의 한글(.hwpx) 문서를 같은 이름의 .md 파일로 바꾸고, 바뀐 문서의 이전 판을 Archive/에 보관합니다.
// 실행: npm run docs
//
// 규칙
// - docs/<문서 폴더>/ 안에 현재 문서 .hwpx를 1개만 둡니다. 예: docs/앱개발계획서/앱개발계획서_v1.1.hwpx
// - 버전은 파일 이름의 _v1.1 에서 읽고, 없으면 문서 본문의 "문서 버전: v1.1" 줄에서 읽습니다.
// - md는 폴더 이름으로 고정해서 만듭니다. 예: docs/앱개발계획서/앱개발계획서.md
// - 마지막 커밋의 .hwpx와 지금 파일이 다르면, 커밋돼 있던 이전 파일을
//   같은 폴더의 Archive/<폴더 이름>_v<이전 버전>.hwpx 로 저장합니다. 손으로 옮겨 둔 것과 같으면 건너뜁니다.
// - .md는 Claude Code와 git diff에서 읽기 위한 사본이라 직접 고치지 않습니다.
// 추가 패키지 없이 Node 기본 기능만 씁니다. .hwp(옛 형식)는 읽지 못하니 한글에서 .hwpx로 저장해 주세요.

import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DOCS_DIR = 'docs';
const ARCHIVE_DIR = 'Archive';

// ---------- zip 읽기 (.hwpx는 zip 파일) ----------
function readZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('zip 형식이 아닙니다');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = new Map();
  for (let n = 0; n < count; n++) {
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(start, start + compSize);
    files.set(name, () => (method === 0 ? raw : inflateRawSync(raw)));
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

// ---------- XML 처리 ----------
function decode(s) {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&');
}

// 머리말·꼬리말·각주 등 본문이 아닌 부분은 건너뜁니다.
const SKIP = new Set(['header', 'footer', 'footNote', 'endNote', 'linesegarray', 'secPr']);

function sectionToBlocks(xml) {
  const blocks = [];
  const tables = []; // 표 안의 표까지 처리하기 위한 스택: { rows, row, cell, para }
  let para = ''; // 표 밖 문단
  let skipDepth = 0;
  let inText = false;

  const cur = () => tables[tables.length - 1];
  const append = (s) => {
    if (tables.length) cur().para += s;
    else para += s;
  };
  const endPara = () => {
    if (tables.length) {
      const t = cur();
      const text = t.para.trim();
      if (text && t.cell) t.cell.push(text);
      t.para = '';
    } else {
      const text = para.trim();
      if (text) blocks.push(text);
      para = '';
    }
  };

  const re = /<(\/?)([\w:]+)([^>]*?)(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(xml))) {
    const [, closing, fullName, , selfClosing, text] = m;
    if (text !== undefined) {
      if (inText && !skipDepth) append(decode(text));
      continue;
    }
    const name = fullName.includes(':') ? fullName.split(':')[1] : fullName;

    if (SKIP.has(name)) {
      if (selfClosing) continue;
      skipDepth += closing ? -1 : 1;
      continue;
    }
    if (skipDepth) continue;

    if (closing) {
      if (name === 't') inText = false;
      else if (name === 'p') endPara();
      else if (name === 'tc') {
        const t = cur();
        t.row.push(t.cell.join('<br>'));
        t.cell = null;
      } else if (name === 'tr') {
        const t = cur();
        t.rows.push(t.row);
        t.row = null;
      } else if (name === 'tbl') {
        const t = tables.pop();
        if (tables.length) {
          // 표 안의 표는 셀 안에 글자만 이어 붙입니다.
          const flat = t.rows.map((r) => r.filter(Boolean).join(' / ')).filter(Boolean).join('<br>');
          if (flat && cur().cell) cur().cell.push(flat);
        } else {
          const md = tableToMarkdown(t.rows);
          if (md) blocks.push(md);
        }
      }
      continue;
    }

    if (name === 't') {
      if (!selfClosing) inText = true;
    } else if (name === 'tab') append(' ');
    else if (name === 'lineBreak') append(tables.length ? '<br>' : '\n');
    else if (name === 'tbl') {
      if (!tables.length) endPara(); // 표 앞 글자를 먼저 내보냄
      tables.push({ rows: [], row: null, cell: null, para: '' });
    } else if (name === 'tr' && tables.length) cur().row = [];
    else if (name === 'tc' && tables.length) cur().cell = [];
  }
  endPara();
  return blocks;
}

function tableToMarkdown(rows) {
  rows = rows.filter((r) => r.some((c) => c));
  if (!rows.length) return '';
  const width = Math.max(...rows.map((r) => r.length));
  const esc = (c) => (c || '').replace(/\|/g, '\\|').replace(/\n/g, '<br>');
  const line = (r) => '| ' + Array.from({ length: width }, (_, i) => esc(r[i])).join(' | ') + ' |';
  return [line(rows[0]), '| ' + Array(width).fill('---').join(' | ') + ' |', ...rows.slice(1).map(line)].join('\n');
}

function hwpxToBlocks(buf) {
  const files = readZip(buf);
  const sections = [...files.keys()]
    .filter((n) => /^Contents\/section\d+\.xml$/.test(n))
    .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
  if (!sections.length) throw new Error('본문(section)을 찾지 못했습니다');
  return sections.flatMap((n) => sectionToBlocks(files.get(n)().toString('utf8')));
}

function findVersion(blocks) {
  for (const b of blocks) {
    const m = b.match(/문서\s*버전\s*[:：]?\s*v?\s*(\d+(?:\.\d+)*)/i);
    if (m) return m[1];
  }
  return null;
}

// 파일 이름의 버전: 앱개발계획서_v1.0.hwpx, 앱개발계획서_1.0.hwpx
function versionFromName(name) {
  const m = name.match(/_v?(\d+(?:\.\d+)+|\d+)\.hwpx$/i);
  return m ? m[1] : null;
}

// ---------- git에서 이전 판 가져와 Archive에 저장 ----------
const toGit = (p) => relative('.', p).split('\\').join('/');

function git(args) {
  return execFileSync('git', ['-c', 'core.quotepath=false', ...args], {
    stdio: ['ignore', 'pipe', 'ignore'],
    maxBuffer: 1 << 28,
  });
}

// 마지막 커밋에서 이 폴더(Archive 제외)에 있던 .hwpx 파일들
function committedHwpx(dir) {
  try {
    return git(['ls-tree', '--name-only', 'HEAD', toGit(dir) + '/'])
      .toString('utf8')
      .split('\n')
      .filter((p) => /\.hwpx$/i.test(p))
      .map((p) => ({ name: p.split('/').pop(), buf: git(['show', `HEAD:${p}`]) }));
  } catch {
    return []; // git이 없거나 아직 커밋이 없음
  }
}

// 마지막 커밋의 판이 지금 파일과 다르면 Archive/에 보관. 이미 같은 내용이 Archive에 있으면 건너뜀
function archivePrevious(dir, stem, current) {
  const archiveDir = join(dir, ARCHIVE_DIR);
  const saved = [];
  for (const prev of committedHwpx(dir)) {
    if (prev.buf.equals(current)) continue;
    mkdirSync(archiveDir, { recursive: true });
    const already = readdirSync(archiveDir).some(
      (n) => /\.hwpx$/i.test(n) && readFileSync(join(archiveDir, n)).equals(prev.buf),
    );
    if (already) continue;

    const version = versionFromName(prev.name) || findVersion(hwpxToBlocks(prev.buf));
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    let target = join(archiveDir, version ? `${stem}_v${version}.hwpx` : `${stem}_${today}.hwpx`);
    if (existsSync(target)) target = target.replace(/\.hwpx$/i, `_${today}.hwpx`);
    for (let i = 2; existsSync(target); i++) target = target.replace(/(_\d+)?\.hwpx$/i, `_${i}.hwpx`);
    writeFileSync(target, prev.buf);
    saved.push(target);
  }
  return saved;
}

// ---------- 실행 ----------
// --hook: Claude Code 세션 시작 때 실행. 바뀐 문서가 있을 때만 알림 문구를 출력
const HOOK = process.argv.includes('--hook');
process.chdir(join(dirname(fileURLToPath(import.meta.url)), '..'));

const log = (s) => !HOOK && console.log(s);
const changed = [];
let failed = false;

// docs/<문서 폴더>/ 마다 Archive 밖의 .hwpx 1개가 현재 문서. md는 폴더 이름으로 고정
for (const folder of readdirSync(DOCS_DIR)) {
  const dir = join(DOCS_DIR, folder);
  if (!statSync(dir).isDirectory()) continue;
  let hwpx = readdirSync(dir).filter((n) => /\.hwpx$/i.test(n));
  if (!hwpx.length) continue;
  if (hwpx.length > 1) {
    // "다른 이름으로 저장"으로 새 버전을 만든 경우: 버전이 가장 높은 파일만 남기고 나머지는 Archive/로 옮김
    const ver = (n) => (versionFromName(n) || '0').split('.').map(Number);
    const cmp = (a, b) => {
      const [x, y] = [ver(a), ver(b)];
      for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
      return statSync(join(dir, a)).mtimeMs - statSync(join(dir, b)).mtimeMs;
    };
    hwpx.sort(cmp);
    const archiveDir = join(dir, ARCHIVE_DIR);
    mkdirSync(archiveDir, { recursive: true });
    for (const old of hwpx.slice(0, -1)) {
      const from = join(dir, old);
      const buf = readFileSync(from);
      const dup = readdirSync(archiveDir).some((n) => /\.hwpx$/i.test(n) && readFileSync(join(archiveDir, n)).equals(buf));
      const v = versionFromName(old) || findVersion(hwpxToBlocks(buf));
      let target = join(archiveDir, v ? `${folder}_v${v}.hwpx` : old);
      for (let i = 2; existsSync(target); i++) target = target.replace(/(_\d+)?\.hwpx$/i, `_${i}.hwpx`);
      if (!dup) {
        writeFileSync(target, buf);
        log(`이전 판 보관: ${relative('.', target)}`);
        changed.push(relative('.', target));
      }
      try {
        unlinkSync(from);
      } catch (e) {
        // 한글에서 열어 둔 파일은 지울 수 없음: 보관본은 이미 있으니 경고만 남기고 계속
        log(`⚠ ${relative('.', from)}을(를) 지우지 못함 (${e.code}). 한글을 닫고 지우거나 npm run docs를 다시 실행하세요.`);
      }
    }
    hwpx = hwpx.slice(-1);
  }

  const src = join(dir, hwpx[0]);
  const out = join(dir, `${folder}.md`);
  try {
    const buf = readFileSync(src);
    const blocks = hwpxToBlocks(buf);
    const version = versionFromName(hwpx[0]) || findVersion(blocks);

    for (const a of archivePrevious(dir, folder, buf)) {
      log(`이전 판 보관: ${relative('.', a)}`);
      changed.push(relative('.', a));
    }

    const header =
      `<!-- 자동 생성 파일입니다. 직접 고치지 말고 ${hwpx[0]}를 고친 뒤 \`npm run docs\`를 실행하세요. -->\n` +
      `<!-- 원본: ${hwpx[0]} / 현재 버전: ${version ? 'v' + version : '표시 없음'} -->\n\n`;
    const md = header + blocks.join('\n\n') + '\n';
    // 내용이 같으면 다시 쓰지 않음 (윈도우 줄바꿈 차이로 git에 변경 표시가 생기는 것 방지)
    const before = existsSync(out) ? readFileSync(out, 'utf8').replace(/\r\n/g, '\n') : null;
    if (before !== md) {
      writeFileSync(out, md);
      changed.push(relative('.', out));
    }
    log(`${relative('.', src)} -> ${relative('.', out)} (${version ? 'v' + version : '버전 표시 없음'})`);
  } catch (e) {
    failed = true;
    console.error(`실패: ${src}: ${e.message}`);
  }
}

if (HOOK && changed.length) {
  console.log(
    `[docs 자동 갱신] 한글 원본이 바뀌어 다음 파일을 새로 만들었습니다: ${changed.join(', ')}. ` +
      '세션 시작 때 불러온 내용과 다를 수 있으니 작업 전에 해당 md를 다시 읽으세요.',
  );
}
if (failed && !HOOK) process.exit(1);
