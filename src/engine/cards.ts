import type { ActionCard, CardId } from './types';

/** 한 주에 쓸 수 있는 노동력 칸 수 */
export const LABOR_PER_WEEK = 3;

/** 시작 예산(원) — 게임 설정값, 밸런스 조정 때 바꿈 */
export const START_BUDGET = 1_500_000;

/**
 * 할 일 카드 목록 (초안).
 * 효과 수치 근거: 기획서 6.3 (농촌진흥청 기상재해 대응기술 가이드북 등)
 * 노동력·비용·짧은 효과 수치는 시안 기준 게임 설정값 — 박서우가 밸런스 조정 때 확정
 */
export const ACTION_CARDS: Record<CardId, ActionCard> = {
  vent: {
    id: 'vent',
    label: '환기창 열기',
    hint: '온도 −3°C · 습도 −8%',
    labor: 1,
    cost: 0,
    effect: '온도·습도를 낮춰요. 바깥이 더우면 효과가 작아요.',
  },
  shade: {
    id: 'shade',
    label: '차광막 치기',
    hint: '온도 −2°C · 광량 ↓ · 2만원',
    labor: 1,
    cost: 20_000,
    effect: '한낮 온도를 최대 4°C 낮추지만 빛도 줄어요.',
  },
  water: {
    id: 'water',
    label: '물 더 주기',
    hint: '수분 ↑ · 과하면 열과',
    labor: 1,
    cost: 5_000,
    effect: '수분을 채워요. 익을 무렵 너무 많이 주면 열매가 터져요.',
  },
  prune: {
    id: 'prune',
    label: '곁순 따기',
    hint: '영양이 열매로 · 활력 ↑',
    labor: 1,
    cost: 0,
    effect: '곁순을 따면 영양이 열매로 가요.',
  },
  curtain: {
    id: 'curtain',
    label: '보온 커튼',
    hint: '밤 온도 +2°C · 3만원',
    labor: 1,
    cost: 30_000,
    effect: '밤 온도를 1~5°C 올려요 (자재에 따라 달라요).',
  },
  lighting: {
    id: 'lighting',
    label: '보광 켜기',
    hint: '빛 부족할 때 수량 ↑ · 5만원',
    labor: 1,
    cost: 50_000,
    effect: '빛이 부족한 시기에 수량을 10~15% 늘려요.',
  },
  // 12-02 추가 (최준원, 병해충 계산 src/engine/pest.ts에서 씀). 비용은 게임 설정값
  pestControl: {
    id: 'pestControl',
    label: '해충 방제',
    hint: '해충 ↓ · 3만원',
    labor: 1,
    cost: 30_000,
    effect: '진딧물·총채벌레·가루이·응애를 줄여요. 이미 옮은 바이러스는 못 고쳐요.',
  },
};

export const CARD_ORDER: CardId[] = ['vent', 'shade', 'water', 'prune', 'curtain', 'lighting', 'pestControl'];
