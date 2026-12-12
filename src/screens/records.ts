import type { GameSettings, GameSummary } from '@/engine';

import { comboKey } from './game-options';

/** 조합 하나의 기록 */
export type GameRecord = {
  settings: GameSettings;
  best: {
    grade: GameSummary['grade'];
    harvestPct: number;
    qualityPct: number;
    /** 상품 수확률 % (12-09부터, 그 전 기록에는 없음) */
    premiumHarvestPct?: number;
    budgetLeft: number;
    crisisHandled: number;
    crisisTotal: number;
    /** 최고 기록을 세운 날 (YYYY-MM-DD) */
    date: string;
  };
  /** 끝까지 해본 횟수 */
  plays: number;
};

/** 조합 이름 → 기록 */
export type RecordBook = Record<string, GameRecord>;

/** 방금 끝난 판이 기록에 어떻게 반영됐는지 (결과 화면 표시용) */
export type RecordResult = {
  isNewBest: boolean;
  /** 전에 있던 최고 기록 (처음 해본 조합이면 없음) */
  previous?: GameRecord['best'];
};

const GRADE_RANK: Record<GameSummary['grade'], number> = { S: 6, 'A+': 5, A: 4, 'B+': 3, B: 2, C: 1 };

type Rankable = Pick<GameRecord['best'], 'grade' | 'harvestPct' | 'premiumHarvestPct'>;

/** a가 b보다 좋은 기록인가: 등급 먼저, 같으면 상품 수확률(예전 기록은 수확률) */
function isBetter(a: Rankable, b: Rankable) {
  const diff = GRADE_RANK[a.grade] - GRADE_RANK[b.grade];
  return diff !== 0 ? diff > 0 : (a.premiumHarvestPct ?? a.harvestPct) > (b.premiumHarvestPct ?? b.harvestPct);
}

function today() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 끝난 판 하나를 기록장에 반영 (원래 기록장은 바꾸지 않고 새로 만들어 돌려줌) */
export function addRecord(book: RecordBook, settings: GameSettings, summary: GameSummary) {
  const key = comboKey(settings);
  const prev = book[key];
  const candidate: GameRecord['best'] = {
    grade: summary.grade,
    harvestPct: summary.harvestPct,
    qualityPct: summary.qualityPct,
    premiumHarvestPct: summary.premiumHarvestPct,
    budgetLeft: summary.budgetLeft,
    crisisHandled: summary.crisisHandled,
    crisisTotal: summary.crisisTotal,
    date: today(),
  };
  const isNewBest = !prev || isBetter(candidate, prev.best);
  const next: RecordBook = {
    ...book,
    [key]: { settings, best: isNewBest ? candidate : prev.best, plays: (prev?.plays ?? 0) + 1 },
  };
  const result: RecordResult = { isNewBest, previous: prev?.best };
  return { book: next, result };
}
