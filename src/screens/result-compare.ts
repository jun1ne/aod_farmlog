import {
  ACTION_CARDS,
  applyWeek,
  createInitialState,
  getChoices,
  summarize,
  type EventChoice,
  type GameState,
  type GameSummary,
  type WeekData,
} from '@/engine';

/**
 * 결과 화면 비교·장부 계산 (기획서 4.3 "실제 농부 관리만 vs 내 선택" → 화면에서는 "기본 온실 vs 내 온실", 7장 "사용 예산")
 *
 * ⚠ 화면 확인용 임시 계산. 엔진의 applyWeek·summarize를 그대로 다시 돌려서 만든다.
 *   엔진 계산이 바뀌면 숫자도 저절로 바뀐다. 실제 농가(스마트팜 데이터 마트) 비교는 데이터가 오면 더함.
 */

/** "기본 온실" = 같은 주 데이터에 내 할 일 카드도, 위기 대응도 더하지 않은 경우 */
const NO_RESPONSE: EventChoice = {
  id: 'farmer-only',
  label: '추가 대응 없음',
  summary: '',
  labor: 0,
  cost: 0,
  mitigation: 0,
  effects: [],
  result: '',
};

export function simulateFarmerOnly(weeks: WeekData[]): GameState {
  return weeks.reduce(
    (state, week) => applyWeek(state, week, [], week.event ? NO_RESPONSE : undefined),
    createInitialState(),
  );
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

export function compareWithFarmer(state: GameState, weeks: WeekData[]): FarmerCompare {
  const mine = summarize(state);
  const farmer = summarize(simulateFarmerOnly(weeks));

  const crises: CrisisCompare[] = state.log
    .filter((l) => l.event)
    .map((l) => {
      const event = l.event!;
      const weekEvent = weeks[l.week - 1]?.event;
      const choice = weekEvent ? getChoices(weekEvent).find((c) => c.id === event.choiceId) : undefined;
      const lossOf = (s: GameSummary) => s.losses.find((x) => x.week === l.week && x.kind === event.kind)?.lossPct ?? 0;
      return {
        week: l.week,
        title: event.title,
        kind: event.kind,
        myChoice: choice?.label ?? '대응',
        farmerLossPct: lossOf(farmer),
        myLossPct: lossOf(mine),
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
