import type { GameSettings, WeekData } from '@/engine';

import multi_2025_forcing from './multi_2025_forcing.json';
import multi_2025_spring from './multi_2025_spring.json';
import { SAMPLE_WEEKS } from './sample-weeks';
import single_2025_forcing from './single_2025_forcing.json';
import single_2025_spring from './single_2025_spring.json';

/**
 * 주 단위 데이터 불러오기 (담당: 박서우)
 *
 * 정제 스크립트가 만든 JSON은 조합마다 하나: src/data/{온실}_{연도}_{작형}.json (예: multi_2024_spring.json)
 * React Native는 실행 중에 파일 이름을 조립해 불러올 수 없어서, JSON을 만들 때마다 아래 표에 import로 한 줄씩 더합니다.
 *   import multi_2024_spring from './multi_2024_spring.json';
 *   const WEEKS = { multi_2024_spring: multi_2024_spring as WeekData[], ... };
 */
const WEEKS: Partial<Record<string, WeekData[]>> = {
  // ⚠ 임시 (12-02 최준원): 병해충 시험용으로 파주 CSV를 정제 없이 주 단위로 자른 것. data/make-temp-weeks.mjs
  //    위기 이벤트 없음. 박서우의 정식 JSON이 나오면 바꿈
  multi_2025_spring: multi_2025_spring as WeekData[],
  multi_2025_forcing: multi_2025_forcing as WeekData[],
  single_2025_spring: single_2025_spring as WeekData[],
  single_2025_forcing: single_2025_forcing as WeekData[],
};

/** 조합 이름 (예: "multi_2024_spring") */
export function weeksKey({ greenhouse, year, season }: GameSettings) {
  return `${greenhouse}_${year}_${season}`;
}

/**
 * settings(온실·연도·작형)에 맞는 주 단위 데이터.
 * TODO(박서우): 진짜 JSON이 생기기 전까지는 없는 조합이면 가짜 데이터(SAMPLE_WEEKS)를 돌려줌
 */
export function loadWeeks(settings: GameSettings): WeekData[] {
  return WEEKS[weeksKey(settings)] ?? SAMPLE_WEEKS;
}
