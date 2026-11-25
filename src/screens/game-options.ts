import type { CropSeason, GameSettings, GreenhouseType } from '@/engine';

/**
 * 시작 화면과 내 기록 화면이 같이 쓰는 선택지.
 * TODO: 연도 선택 방식(랜덤·특징 표시·선택 빼기)은 파주 데이터를 보고 정함 — 바뀌면 YEARS와 comboKey만 고치면 됨
 */

export const GREENHOUSES: { id: GreenhouseType; label: string; desc: string }[] = [
  { id: 'multi', label: '연동온실', desc: '넓은 온실 · 여름 고온 잦음' },
  { id: 'single', label: '단동온실', desc: '작은 온실 · 습도 높음' },
];

export const SEASONS: { id: CropSeason; label: string; desc: string }[] = [
  { id: 'spring', label: '봄재배', desc: '3월 정식' },
  { id: 'forcing', label: '촉성재배', desc: '9월 정식' },
];

/** 고를 수 있는 실제 날씨 연도 — 파주 데이터 사용 기간(2023-11-22 ~ 2026-06-30) 기준 */
export const YEARS = [2024, 2025];

export const GREENHOUSE_LABEL: Record<GreenhouseType, string> = { multi: '연동온실', single: '단동온실' };
export const SEASON_LABEL: Record<CropSeason, string> = { spring: '봄재배', forcing: '촉성재배' };

/** 기록을 나누는 조합 이름 (예: "2024-spring-multi") */
export function comboKey(s: GameSettings) {
  return `${s.year}-${s.season}-${s.greenhouse}`;
}

/** 내 기록 화면에 보여 줄 모든 조합 (연도 → 작형 → 온실 순) */
export function allCombos(): GameSettings[] {
  return YEARS.flatMap((year) =>
    SEASONS.flatMap((s) => GREENHOUSES.map((g) => ({ year, season: s.id, greenhouse: g.id }))),
  );
}
