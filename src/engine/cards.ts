import type { ActionCard, CardId } from './types';

/** 한 주에 쓸 수 있는 노동력 칸 수 */
export const LABOR_PER_WEEK = 3;

/** 시작 예산(원) — 게임 설정값, 밸런스 조정 때 바꿈 */
export const START_BUDGET = 1_000_000;

/**
 * 할 일 카드 목록 (초안).
 * 효과 수치 근거: 기획서 6.3 (농촌진흥청 기상재해 대응기술 가이드북 등)
 * 노동력·비용은 게임 설정값 — 박서우가 밸런스 조정 때 확정
 */
export const ACTION_CARDS: Record<CardId, ActionCard> = {
  vent: { id: 'vent', label: '환기창 열기', labor: 1, cost: 0, effect: '온도·습도 하강 (바깥이 더우면 효과 작음)' },
  shade: { id: 'shade', label: '차광막 치기', labor: 1, cost: 30_000, effect: '온도 최대 4°C 하강, 빛 감소' },
  water: { id: 'water', label: '물 주기', labor: 1, cost: 5_000, effect: '수분 보충, 너무 많으면 열과 위험' },
  prune: { id: 'prune', label: '곁순 따기', labor: 1, cost: 0, effect: '활력 유지, 착과 도움' },
  curtain: { id: 'curtain', label: '보온 커튼', labor: 1, cost: 40_000, effect: '밤 온도 1~5°C 상승 (자재에 따라 다름)' },
  lighting: { id: 'lighting', label: '보광 켜기', labor: 1, cost: 50_000, effect: '빛이 부족한 시기 수량 10~15% 증가' },
};

export const CARD_ORDER: CardId[] = ['vent', 'shade', 'water', 'prune', 'curtain', 'lighting'];
