import {
  ACTION_CARDS,
  getChoices,
  nothingGame,
  growthResult,
  summarize,
  type GameSettings,
  type GameState,
  type GameSummary,
  type WeekData,
} from '@/engine';

/**
 * 결과 화면 비교·장부 계산 (기획서 4.3 "실제 농부 관리만 vs 내 선택" → 화면에서는 "기본 온실 vs 내 온실", 7장 "사용 예산")
 *
 * 12-09 결정: 비교 기준 = "아무것도 안 했을 때"(파주 실측 그대로, 카드·위기 대응 없음. 물·곁순도 안 함)를
 * 생육 + 병해충까지 끝까지 돌린 판 (엔진 grade.ts nothingGame, 판마다 한 번만 계산). 예전 "기본 관리" 비교는 뺌.
 * 실제 농가(스마트팜 데이터 마트) 비교는 데이터가 오면 더함.
 */

/** 아무것도 안 했을 때의 판 */
export function simulateFarmerOnly(weeks: WeekData[], settings: GameSettings): GameState {
  return nothingGame(weeks, settings);
}

export type CrisisCompare = {
  week: number;
  title: string;
  kind: GameSummary['losses'][number]['kind'];
  /** 내가 고른 대응 */
  myChoice: string;
  farmerLossPct: number;
  myLossPct: number;
};

export type FarmerCompare = {
  farmer: GameSummary;
  mine: GameSummary;
  crises: CrisisCompare[];
};

export function compareWithFarmer(state: GameState, weeks: WeekData[], settings: GameSettings): FarmerCompare {
  const mine = summarize(state);
  const farmerState = simulateFarmerOnly(weeks, settings);
  const farmer = summarize(farmerState);

  // 위기 주에 생육으로 잃은 열매(수확 %). summary는 상위 5줄만 남기므로 로그에서 직접 셈 (summary.ts와 같은 식)
  const crisisLossPct = (s: GameState, week: number) => {
    const lost = s.log.find((x) => x.week === week)?.growth.losses;
    if (!lost) return 0;
    const potential = Math.max(1, growthResult(s.growth).potentialFruits);
    return Math.round(((lost.heat + lost.warmNight + lost.cold + lost.crack) / potential) * 100);
  };

  const crises: CrisisCompare[] = state.log
    .filter((l) => l.event)
    .map((l) => {
      const event = l.event!;
      const weekEvent = weeks[l.week - 1]?.event;
      const choice = weekEvent ? getChoices(weekEvent).find((c) => c.id === event.choiceId) : undefined;
      return {
        week: l.week,
        title: event.title,
        kind: event.kind,
        myChoice: choice?.label ?? '대응 안 함',
        farmerLossPct: crisisLossPct(farmerState, l.week),
        myLossPct: crisisLossPct(state, l.week),
      };
    });

  return { farmer, mine, crises };
}

export type LedgerLine = { label: string; count: number; total: number; kind: 'card' | 'crisis' };

/** 농사 장부: 쓴 돈을 카드·위기 대응별로 묶음 (비싼 순) */
export function buildLedger(state: GameState, weeks: WeekData[]): LedgerLine[] {
  const lines = new Map<string, LedgerLine>();
  const add = (label: string, cost: number, kind: LedgerLine['kind']) => {
    if (cost <= 0) return;
    const prev = lines.get(label);
    lines.set(label, { label, kind, count: (prev?.count ?? 0) + 1, total: (prev?.total ?? 0) + cost });
  };

  for (const l of state.log) {
    for (const id of l.cards) add(ACTION_CARDS[id].label, ACTION_CARDS[id].cost, 'card');
    if (l.event) {
      const weekEvent = weeks[l.week - 1]?.event;
      const choice = weekEvent ? getChoices(weekEvent).find((c) => c.id === l.event!.choiceId) : undefined;
      if (choice) add(`위기 대응 · ${choice.label}`, choice.cost, 'crisis');
    }
  }
  return [...lines.values()].sort((a, b) => b.total - a.total);
}
