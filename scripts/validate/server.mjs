// 팜로그 검증 도구 (개발용, PC에서만): 게임 결과 화면의 [검증 엑셀 열기]가 내 판 기록을 보내면
// 시뮬레이션(validate.ts --play) → 엑셀(make_xlsx.py) → 엑셀 열기까지 대신 함.
// 브라우저는 PC에서 프로그램을 실행하거나 파일을 열 수 없어서 이 도구가 중간에서 맡음.
// 실행: npm run web:verify (앱 웹 + 검증 도구 같이) 또는 npm run validate:server (검증 도구만)
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';

export const PORT = 8790;
const XLSX = resolve('docs/검증/팜로그_로직검증.xlsx');
const PLAY = 'docs/검증/내판.json';
let busy = false;

function run(cmd, args) {
  return new Promise((ok, fail) => {
    const p = spawn(cmd, args, { shell: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
    let err = '';
    p.stdout.on('data', () => {});
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => (code === 0 ? ok() : fail(new Error(err.split('\n').filter(Boolean).slice(-3).join(' ') || `종료 코드 ${code}`))));
  });
}

function reply(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' });
  res.end(JSON.stringify(body));
}

createServer((req, res) => {
  if (req.method === 'OPTIONS') return reply(res, 204, {});
  if (req.method === 'GET' && req.url === '/ping') return reply(res, 200, { ok: true });
  if (req.method !== 'POST' || req.url !== '/validate') return reply(res, 404, { ok: false, message: '없는 주소' });
  if (busy) return reply(res, 409, { ok: false, message: '이미 검증 중이에요. 잠시 뒤에 다시 눌러 주세요.' });
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', async () => {
    busy = true;
    const t0 = Date.now();
    try {
      const play = JSON.parse(body);
      mkdirSync('docs/검증', { recursive: true });
      writeFileSync(PLAY, JSON.stringify(play, null, 1), 'utf8');
      console.log(`[검증 도구] ${play.settings?.greenhouse}·${play.settings?.season} 판 검증 시작`);
      await run('node', ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', '--import', './scripts/pest/reg.mjs', 'scripts/validate/validate.ts', '--play', PLAY]);
      try {
        await run('python', ['scripts/validate/make_xlsx.py']);
      } catch (e) {
        throw new Error(/Permission|PermissionError|denied/i.test(e.message) ? '엑셀 파일이 열려 있어서 저장하지 못했어요. 엑셀을 닫고 다시 눌러 주세요.' : e.message);
      }
      if (!process.env.VERIFY_NO_OPEN) spawn('cmd', ['/c', 'start', '""', `"${XLSX}"`], { shell: true, detached: true, stdio: 'ignore' }).unref();
      const sec = Math.round((Date.now() - t0) / 1000);
      console.log(`[검증 도구] 엑셀 열기 (${sec}초)`);
      reply(res, 200, { ok: true, message: `엑셀을 열었어요 (${sec}초)`, file: XLSX });
    } catch (e) {
      console.log('[검증 도구] 실패:', e.message);
      reply(res, 500, { ok: false, message: e.message });
    } finally {
      busy = false;
    }
  });
}).listen(PORT, '127.0.0.1', () => console.log(`[검증 도구] 켜짐 — 게임 결과 화면(웹)에서 [검증 엑셀 열기]를 누르세요 (http://127.0.0.1:${PORT})`));
