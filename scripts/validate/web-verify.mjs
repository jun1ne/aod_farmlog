// npm run web:verify — 앱(웹)과 검증 도구를 명령 하나로 같이 켬. Ctrl+C면 둘 다 꺼짐
import { spawn } from 'node:child_process';

const procs = [
  spawn('node', ['scripts/validate/server.mjs'], { stdio: 'inherit', shell: true }),
  spawn('npx', ['expo', 'start', '--web'], { stdio: 'inherit', shell: true }),
];
const stop = () => {
  for (const p of procs) if (!p.killed) spawn('taskkill', ['/pid', String(p.pid), '/t', '/f'], { stdio: 'ignore', shell: true });
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
for (const p of procs) p.on('exit', stop);
