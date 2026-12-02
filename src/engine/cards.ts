import type { ActionCard, CardId } from './types';

/** 한 주에 고를 수 있는 카드 수의 최대값 (위기 주 3장, 평소 2장은 actions.ts의 cardSlots) */
export const LABOR_PER_WEEK = 3;

/** 시작 예산(원) — 게임 설정값, 밸런스 조정 때 바꿈 */
export const START_BUDGET = 1_500_000;

/**
 * 할 일 카드 목록 (초안).
 * 효과 수치 근거: 기획서 6.3 (농촌진흥청 기상재해 대응기술 가이드북 등)
 * 효과 계산은 actions.ts(adjustEnvironment)와 growth.ts(물·곁순). 노동력·비용은 시안 기준 게임 설정값
 */
export const ACTION_CARDS: Record<CardId, ActionCard> = {
  vent: {
    id: 'vent',
    label: '환기창 열기',
    hint: '낮 2~3°C ↓ · 습도 ↓ · 선선한 날엔 식음',
    labor: 1,
    cost: 0,
    effect: '낮에 덥거나 습하면 창을 열어 온도를 2~3°C 낮추고 습도도 낮춰요. 바깥도 더운 한여름엔 효과가 작고, 선선한 날 열면 오히려 식어요.',
  },
  shade: {
    id: 'shade',
    label: '차광막 치기',
    hint: '한낮 최대 4°C ↓ · 빛 ↓ · 2만원',
    labor: 1,
    cost: 20_000,
    effect: '한낮 온도를 최대 4°C 낮추지만 빛도 많이 줄어요. 너무 자주 치면 열매 색과 단맛이 떨어져요.',
  },
  water: {
    id: 'water',
    label: '물 더 주기',
    hint: '수분 ↑ · 너무 잦으면 열과',
    labor: 1,
    cost: 5_000,
    effect: '흙 수분을 채워요. 안 주면 시들고, 너무 자주 주면 익을 무렵 열매가 터져요(열과). 더운 주엔 더 빨리 말라요.',
  },
  prune: {
    id: 'prune',
    label: '곁순 따기',
    hint: '영양이 열매로 · 오래 두면 활력 ↓',
    labor: 1,
    cost: 0,
    effect: '곁순을 따면 영양이 열매로 가요. 오래 두면 곁순이 영양을 나눠 가져 활력이 떨어져요.',
  },
  curtain: {
    id: 'curtain',
    label: '보온 커튼',
    hint: '밤 1~2°C ↑ · 습도 ↑ · 3만원',
    labor: 1,
    cost: 30_000,
    effect: '밤 온도를 1~2°C 올려요(폴리에틸렌 커튼 기준, 자재에 따라 최대 4~5°C). 대신 습도가 조금 오르고, 따뜻한 밤에 치면 밤이 너무 더워져요.',
  },
  lighting: {
    id: 'lighting',
    label: '보광 켜기',
    hint: '빛 부족한 날 보충 · 5만원',
    labor: 1,
    cost: 50_000,
    effect: '흐린 날 빛을 보태 열매 색과 단맛을 지켜요(빛이 부족한 시기 수량 10~15% ↑). 빛이 충분한 주엔 효과가 없어요.',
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
