/**
 * 위기 선택지에 필요한 장비 (담당: 최준원) — 12-14 화면 시안 "위기 선택지에서 장비 들이기"
 *
 * 선택지 표(src/engine/event-choices.ts, 담당: 박서우)는 그대로 두고, 여기서 "이 선택지는 이 장비가 있어야 함"만 이어 줌.
 * 장비가 없는 온실이 그 선택지를 고르면 장비를 함께 들임 (지원 없이 내 돈, 다음 주부터 설정에서 씀).
 * 이어 준 것: 커튼 치기 → 보온커튼(1층), 난방 더 하기 → 온풍기, 환기 → 천창 개폐기.
 * (12-15 난방기는 설계에서 꼭 고르게 돼서 '난방 더 하기'는 실제로는 안 붙음. 차광막은 선택지 비용에 든 차광망이라 뺌)
 */
import type { EventKind } from '@/engine';

import { buyInfo, man, type BuyKey, type FarmPlan } from './farm-plan';
import { controlsOf } from './greenhouse';

const NEED: Partial<Record<EventKind, Record<string, BuyKey[]>>> = {
  cold: { curtain: ['curtain'], heat: ['oil'] },
  heat: { 'vent-max': ['vent'], 'vent-shade': ['vent'] },
  humid: { 'vent-time': ['vent'], leaf: ['vent'] },
};

/** 그 선택지를 고르면 함께 들여야 하는 장비 */
export function missingFor(plan: FarmPlan, kind: EventKind, choiceId: string): BuyKey[] {
  if (plan.mode === 'rent') return [];
  const c = controlsOf(plan);
  const have = (k: BuyKey) =>
    k === 'vent' ? c.vent : k === 'curtain' ? c.curtain : k === 'oil' ? c.heater : k === 'irr' ? c.irr : plan.equip[k] || (plan.bought ?? []).includes(k);
  return (NEED[kind]?.[choiceId] ?? []).filter((k) => !have(k));
}

/** 선택지 버튼의 노란 줄과 설치비 */
export function buyLabel(plan: FarmPlan, keys: BuyKey[]) {
  const items = keys.map((k) => buyInfo(plan, k));
  return {
    text: `설치 포함 · ${items.map((it) => it.name.replace(/ \d+대$/, '')).join(' · ')}`,
    cost: `+${man(items.reduce((s, it) => s + (it.price ?? 0), 0))}`,
  };
}

/** 받침 있으면 '을', 없으면 '를' */
const eul = (w: string) => {
  const c = w.charCodeAt(w.length - 1);
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? '을' : '를';
};

const NEXT: Partial<Record<BuyKey, string>> = {
  curtain: '다음 주부터 주간 설정에서 커튼 자동 닫기를 쓸 수 있어요.',
  oil: '다음 주부터 주간 설정에서 밤 난방 온도를 정할 수 있어요.',
  vent: '다음 주부터 주간 설정에서 천창 여는 온도를 정할 수 있어요.',
};

/** 고른 뒤 이번 주 정리에 붙는 글 */
export function buyResult(plan: FarmPlan, keys: BuyKey[]) {
  return keys
    .map((k) => {
      const it = buyInfo(plan, k), price = `${man(it.price ?? 0)} 원`;
      const how = k === 'oil' ? `${price}, 장비 지원은 원래 없고 농기계 융자 대상` : `${price}, 지원 없이 내 돈`;
      const tail = k === 'oil' ? '' : ' 미리 설계에 넣었다면 보조 55%를 받을 수 있었어요.';
      return `${it.name}${eul(it.name)} 들였어요(${how}). ${NEXT[k] ?? ''}${tail}`.replace('  ', ' ').trim();
    })
    .join(' ');
}
