import { createContext, useContext, useState, type ReactNode } from 'react';

import { SAMPLE_WEEKS } from '@/data/sample-weeks';
import {
  applyWeek,
  createInitialState,
  type CardId,
  type EventChoice,
  type GameSettings,
  type GameState,
  type WeekData,
} from '@/engine';

/**
 * 게임 진행 상태 관리 (담당: 최준원)
 * 화면들이 같은 판을 공유하도록 앱 전체를 감쌉니다. 계산은 모두 엔진(src/engine/)이 합니다.
 */

type GameContextValue = {
  settings: GameSettings;
  state: GameState;
  weeks: WeekData[];
  /** 지금 진행할 주의 데이터 (다 끝났으면 undefined) */
  currentWeek?: WeekData;
  finished: boolean;
  start: (settings: GameSettings) => void;
  /** 고른 카드로 이번 주 진행. 이벤트가 있는 주면 이벤트 선택도 함께 넘김 */
  playWeek: (cards: CardId[], eventChoice?: EventChoice) => void;
};

const DEFAULT_SETTINGS: GameSettings = { greenhouse: 'multi', season: 'spring', year: 2025 };

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [state, setState] = useState<GameState>(createInitialState);
  // TODO: settings(온실·작형·연도)에 맞는 실제 JSON으로 바꾸기. 지금은 가짜 데이터 하나
  const weeks = SAMPLE_WEEKS;

  const currentWeek = weeks[state.week - 1];

  const value: GameContextValue = {
    settings,
    state,
    weeks,
    currentWeek,
    finished: !currentWeek,
    start: (next) => {
      setSettings(next);
      setState(createInitialState());
    },
    playWeek: (cards, eventChoice) => {
      if (!currentWeek) return;
      setState((prev) => applyWeek(prev, currentWeek, cards, eventChoice));
    },
  };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame() {
  const value = useContext(GameContext);
  if (!value) throw new Error('useGame은 GameProvider 안에서만 쓸 수 있어요');
  return value;
}
