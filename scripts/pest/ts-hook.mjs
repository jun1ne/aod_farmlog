import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// 앱 경로 별칭 '@/…' = src/… (tsconfig paths와 같게)
const SRC = new URL('../../src/', import.meta.url);

export async function resolve(spec, ctx, next) {
  if (spec.startsWith('@/')) spec = new URL(spec.slice(2), SRC).href;
  try {
    return await next(spec, ctx);
  } catch (e) {
    if (!(spec.startsWith('.') || spec.startsWith('file:'))) throw e;
    // './cards' → './cards.ts', '@/engine' → 'src/engine/index.ts' (폴더 import)
    try {
      return await next(spec + '.ts', ctx);
    } catch {
      return next(spec + '/index.ts', ctx);
    }
  }
}

// 앱(Metro)처럼 JSON을 import 속성 없이 불러오게 함 (예: budget.ts의 price.json)
export async function load(url, ctx, next) {
  if (url.endsWith('.json')) {
    const json = readFileSync(fileURLToPath(url), 'utf8');
    return { format: 'module', source: `export default ${json};`, shortCircuit: true };
  }
  return next(url, ctx);
}

