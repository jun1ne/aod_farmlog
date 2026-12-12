import type { ActionCard, CardId } from './types';

/** 한 주에 고르는 카드 수의 최대값 = 할 일 카드 2장(actions.ts cardSlots) + 위기 주 위기 대응 1장 */
export const LABOR_PER_WEEK = 3;

/**
 * 시작 운영자금(원) — 게임 설정값 (12-09). 한 작기 기본 경영비 374.6만 원(budget.ts BASE_PER_CROP)을 내고도
 * 설비 한두 개를 들일 여유가 있는 정도. 수확한 주마다 매출이 들어옴
 */
export const START_BUDGET = 5_000_000;

/**
 * 할 일 카드 목록 (초안).
 * 효과 수치 근거: 기획서 6.3 (농촌진흥청 기상재해 대응기술 가이드북 등)
 * 효과 계산은 actions.ts(adjustEnvironment)와 growth.ts(물·곁순).
 * 비용(cost)은 처음 쓸 때 값의 참고용. 실제 금액은 budget.ts의 cardCost(설비는 설치 뒤 운영비만)로 계산해 화면에 보여 줌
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
    hint: '한낮 최대 4°C ↓ · 빛 ↓',
    labor: 1,
    cost: 600_000,
    effect: '한낮 온도를 최대 4°C 낮추지만 빛도 많이 줄어요. 너무 자주 치면 열매 색과 단맛이 떨어져요.',
  },
  water: {
    id: 'water',
    label: '물 더 주기',
    hint: '수분 ↑ · 너무 잦으면 열과',
    labor: 1,
    cost: 12_500,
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
    hint: '밤 1~2°C ↑ · 결로 ↓',
    labor: 1,
    cost: 1_300_000,
    effect: '밤 온도를 1~2°C 올려요(폴리에틸렌 커튼 기준, 자재에 따라 최대 4~5°C). 밤에 잎이 차가워지는 걸 막아 잎에 이슬(결로)이 덜 맺혀요. 공기 습도는 그대로이고, 따뜻한 밤에 치면 밤이 너무 더워져요.',
  },
  lighting: {
    id: 'lighting',
    label: '보광 켜기',
    hint: '빛 부족한 날 보충',
    labor: 1,
    cost: 3_104_111,
    effect: '흐린 날 빛을 보태 열매 색과 단맛을 지켜요(빛이 부족한 시기 수량 10~15% ↑). 빛이 충분한 주엔 효과가 없어요.',
  },
  // 12-02 추가 (최준원, 병해충 계산 src/engine/pest.ts에서 씀)
  pestControl: {
    id: 'pestControl',
    label: '해충 방제(살충제)',
    hint: '해충 ↓',
    labor: 1,
    cost: 39_500,
    effect: '살충제로 진딧물·총채벌레·가루이·응애를 줄여요. 곰팡이병·역병에는 안 듣고, 이미 옮은 바이러스는 못 고쳐요.',
  },
  // 12-07 추가 (최준원, pest.ts). 실제 농가가 하는 약제 방제
  fungicide: {
    id: 'fungicide',
    label: '병 방제(살균제)',
    hint: '곰팡이·역병 ↓',
    labor: 1,
    cost: 39_500,
    effect: '살균제를 뿌려 곰팡이병·역병을 줄이고, 그 주에는 새로 옮는 것도 막아요. 같은 약을 3주 넘게 이어 쓰면 잘 안 들어요. 벌레(해충)와 세균병·바이러스에는 안 들어요.',
  },
};

export const CARD_ORDER: CardId[] = ['vent', 'shade', 'water', 'prune', 'curtain', 'lighting', 'pestControl', 'fungicide'];
