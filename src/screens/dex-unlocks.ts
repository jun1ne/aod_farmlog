import { growthStage, RISK_NAME, type CardId, type GameState, type RiskId } from '@/engine';

/**
 * 위기 대응 말고 도감 카드를 얻는 길 (화면 쪽 규칙, 엔진 판정과 무관)
 * 카드 내용은 src/data/dex-cards.ts, 이름이 같아야 기록됩니다.
 */

/** 할 일 카드를 처음 쓰면 얻는 관리 기술 카드 */
export const ACTION_DEX: Partial<Record<CardId, string>> = {
  vent: '환기의 기본',
  shade: '차광막',
  water: '물 주기와 열과',
  prune: '곁순 따기',
  curtain: '보온 커튼 효과',
  lighting: '보광',
  pestControl: '해충 방제',
  fungicide: '병 방제',
};

/** 생육 단계(엔진 growthStage)에 들어서면 얻는 자라는 과정 카드 */
export const STAGE_DEX: Record<string, string> = {
  정식기: '정식',
  생장기: '줄기와 열매의 균형',
  개화기: '토마토 꽃과 수정',
  착과기: '열매가 익는 시간',
  수확기: '첫 수확',
};

/** 이번 주를 진행하면서 새로 얻을 수 있는 카드 이름 */
export function unlocksForWeek(week: number, cards: CardId[]): string[] {
  const stage = STAGE_DEX[growthStage(week)];
  const fromCards = cards.flatMap((id) => (ACTION_DEX[id] ? [ACTION_DEX[id]] : []));
  return [...(stage ? [stage] : []), ...fromCards];
}

/** 이번 주에 처음 발생한 병해충의 도감 카드 (카드 이름 = RISK_NAME, 주 끝 WeekLog.pest.outbreaks) */
export function pestUnlocks(state: GameState): string[] {
  const outbreaks: RiskId[] = state.log.at(-1)?.pest?.outbreaks ?? [];
  return outbreaks.map((id) => RISK_NAME[id]);
}
