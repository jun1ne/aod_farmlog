// 엔진 파일의 확장자 없는 import('./cards')를 node에서 .ts로 찾게 하는 훅 (game-sim.ts용)
import { register } from 'node:module';
register('./ts-hook.mjs', import.meta.url);
