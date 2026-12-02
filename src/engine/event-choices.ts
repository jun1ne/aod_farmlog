import type { EventChoice, EventKind, WeekEvent } from './types';

/**
 * 위기 종류별 선택지 표 (담당: 박서우)
 *
 * 주 데이터(JSON)의 event에는 실제로 일어난 일만 들어 있고, 고를 수 있는 대응은 여기에 한 번만 씁니다.
 * 밸런스(노동력·비용·mitigation)를 바꿀 때는 이 파일만 고치면 모든 연도·온실에 똑같이 적용됩니다.
 *
 * ⚠ 수치는 게임 설정값(임시). 근거는 기획서 6.3, 밸런스 조정 때 박서우가 확정
 * dex 이름은 src/data/dex-cards.ts 의 카드 name과 같아야 도감에 기록됩니다.
 */
export const EVENT_CHOICES: Record<EventKind, EventChoice[]> = {
  heat: [
    {
      id: 'vent-max',
      label: '환기만 최대로',
      summary: '밤에도 창을 열어 식히지만 한낮엔 2~3도밖에 못 내려요',
      labor: 3,
      cost: 0,
      mitigation: 0.3,
      effects: ['ventMax'],
      result: '밤에도 창을 열어 밤 더위는 덜었지만, 한낮 온도는 충분히 못 낮췄어요. 여름엔 바깥도 더워서 환기 효과가 작아요.',
      dex: '여름 환기의 한계',
    },
    {
      id: 'vent-shade',
      label: '환기 + 차광막',
      summary: '광량이 줄어 생장은 조금 느려져요',
      labor: 2,
      cost: 20_000,
      mitigation: 0.7,
      effects: ['vent', 'shade'],
      result: '차광으로 한낮 온도를 낮춰 꽃이 덜 떨어졌어요. 대신 빛이 줄어 열매가 조금 늦게 익어요.',
      dex: '고온 착과 불량',
    },
    {
      id: 'fog',
      label: '포그(미세 분무) 설치',
      summary: '효과는 크지만 예산이 크게 줄어요',
      labor: 1,
      cost: 350_000,
      mitigation: 0.85,
      effects: ['fog'],
      result: '포그로 4~5°C를 낮췄어요. 습도가 올라 병해 위험은 조금 커졌어요.',
      dex: '포그 냉방',
    },
  ],
  cold: [
    {
      id: 'wait',
      label: '그냥 버틴다',
      summary: '돈은 안 들지만 성장이 멈출 수 있어요',
      labor: 0,
      cost: 0,
      mitigation: 0.1,
      effects: [],
      result: '밤새 추위에 성장이 거의 멈췄어요. 어린 모종은 저온에 특히 약해요.',
      dex: '저온 생육 정지',
    },
    {
      id: 'curtain',
      label: '보온 커튼 치기',
      summary: '밤 온도 2~3°C 상승',
      labor: 1,
      cost: 30_000,
      mitigation: 0.6,
      effects: ['curtain'],
      result: '커튼 덕분에 밤 온도가 2~3°C 올라 모종이 잘 버텼어요.',
      dex: '보온 커튼 효과',
    },
    {
      id: 'heat',
      label: '난방 더 하기',
      summary: '확실하지만 연료비가 커요',
      labor: 1,
      cost: 150_000,
      mitigation: 0.9,
      effects: ['heater'],
      result: '난방으로 밤에도 15°C 이상을 지켰어요. 대신 연료비가 많이 들었어요.',
      dex: '난방과 연료비',
    },
  ],
  humid: [
    {
      id: 'wait',
      label: '지켜본다',
      summary: '돈은 안 들지만 병이 번질 수 있어요',
      labor: 0,
      cost: 0,
      mitigation: 0.1,
      effects: [],
      result: '습한 날이 이어져 잎에 곰팡이가 피기 시작했어요.',
      dex: '잿빛곰팡이병',
    },
    {
      id: 'vent-time',
      label: '맑은 시간에 환기',
      summary: '노동력이 들지만 효과가 좋아요',
      labor: 2,
      cost: 0,
      mitigation: 0.6,
      effects: ['vent'],
      result: '비가 그친 틈에 환기해서 습도를 낮췄어요. 환기는 타이밍이 중요해요.',
      dex: '고습과 환기 타이밍',
    },
    {
      id: 'leaf',
      label: '아랫잎 따기 + 환기',
      summary: '바람길이 생겨 병이 덜 번져요',
      labor: 3,
      cost: 0,
      mitigation: 0.8,
      effects: ['vent', 'leafThin'],
      result: '아랫잎을 따서 바람이 잘 통하게 했어요. 병이 거의 번지지 않았어요.',
      dex: '적엽과 통풍',
    },
  ],
  // TODO(박서우): 일조 부족 선택지는 새로 쓴 초안. 도감 카드가 아직 없어서 dex는 비워 둠
  dark: [
    {
      id: 'wait',
      label: '그냥 기다린다',
      summary: '돈은 안 들지만 열매 색과 맛이 떨어져요',
      labor: 0,
      cost: 0,
      mitigation: 0.1,
      effects: [],
      result: '빛이 모자라 열매 착색이 늦어지고 당도가 떨어졌어요.',
    },
    {
      id: 'clean-film',
      label: '비닐 닦고 커튼 걷기',
      summary: '돈은 안 들지만 노동력이 많이 들어요',
      labor: 2,
      cost: 0,
      mitigation: 0.4,
      effects: ['cleanFilm'],
      result: '온실 비닐을 닦고 커튼을 걷어 들어오는 빛을 최대한 늘렸어요.',
    },
    {
      id: 'lighting',
      label: '보광등 켜기',
      summary: '수량을 지키지만 전기료가 들어요',
      labor: 1,
      cost: 120_000,
      mitigation: 0.8,
      effects: ['lighting'],
      result: '보광으로 빛을 보충했어요. 저일조 시기에 수량을 10~15% 지킬 수 있어요.',
    },
  ],
};

/** 그 주 위기에 고를 수 있는 선택지 */
export function getChoices(event: WeekEvent): EventChoice[] {
  return EVENT_CHOICES[event.kind];
}
