import type { WeekData, WeekEvent } from '@/engine';

/**
 * ⚠ 가짜 데이터 — 화면 확인용입니다.
 * 파주 연동온실 여름 패턴(새벽 23°C → 오후 32°C, CO2 새벽 500 → 오후 400ppm)을 흉내 낸 값이고,
 * 박서우가 파주 센서 데이터로 만든 주 단위 JSON이 들어오면 이 파일 대신 그 JSON을 읽습니다.
 */

const SLOTS_PER_WEEK = 7 * 48; // 30분 간격 × 7일
const TOTAL_WEEKS = 20;

const COLD_EVENT: WeekEvent = {
  id: 'cold-spring',
  kind: 'cold',
  title: '꽃샘추위 밤 저온',
  source: '(예시) 파주 연동온실 실측 · 3월',
  detail: '정식하자마자 밤 온도가 5°C 가까이 떨어졌어요. 어린 모종이 버틸 수 있게 할까요?',
  choices: [
    {
      id: 'wait',
      label: '그냥 버틴다',
      summary: '돈은 안 들지만 성장이 멈출 수 있어요',
      labor: 0,
      cost: 0,
      mitigation: 0.1,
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
      result: '난방으로 밤에도 15°C 이상을 지켰어요. 대신 연료비가 많이 들었어요.',
      dex: '난방과 연료비',
    },
  ],
};

const HEAT_EVENT: WeekEvent = {
  id: 'heat-summer',
  kind: 'heat',
  title: '폭염 사흘 연속',
  source: '(예시) 파주 연동온실 실측 · 7월',
  detail: '실제 이 온실은 사흘 내내 한낮에 위험선 가까이 올라갔어요. 노동력 3칸으로 어떻게 버틸까요?',
  choices: [
    {
      id: 'vent-max',
      label: '환기만 최대로',
      summary: '돈은 안 들지만 한낮엔 2~3도밖에 못 내려요',
      labor: 3,
      cost: 0,
      mitigation: 0.3,
      result: '환기만으로는 한낮 온도를 충분히 못 낮췄어요. 여름엔 바깥도 더워서 환기 효과가 작아요.',
      dex: '여름 환기의 한계',
    },
    {
      id: 'vent-shade',
      label: '환기 + 차광막',
      summary: '광량이 줄어 생장은 조금 느려져요',
      labor: 2,
      cost: 20_000,
      mitigation: 0.7,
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
      result: '포그로 4~5°C를 낮췄어요. 습도가 올라 병해 위험은 조금 커졌어요.',
      dex: '포그 냉방',
    },
  ],
};

const HUMID_EVENT: WeekEvent = {
  id: 'humid-monsoon',
  kind: 'humid',
  title: '장마철 고습',
  source: '(예시) 파주 단동온실 실측 · 7월',
  detail: '일주일 내내 습도가 90%를 넘었어요. 잿빛곰팡이병이 생기기 좋은 날씨예요.',
  choices: [
    {
      id: 'wait',
      label: '지켜본다',
      summary: '돈은 안 들지만 병이 번질 수 있어요',
      labor: 0,
      cost: 0,
      mitigation: 0.1,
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
      result: '아랫잎을 따서 바람이 잘 통하게 했어요. 병이 거의 번지지 않았어요.',
      dex: '적엽과 통풍',
    },
  ],
};

/** 주차별 계절 기준 온도 (3월 정식 → 7월 수확, 봄재배 흉내) */
function baseTemp(week: number) {
  return 17 + (week / TOTAL_WEEKS) * 9;
}

function fakeWeek(week: number) {
  const temp: number[] = [];
  const humidity: number[] = [];
  const co2: number[] = [];
  const light: number[] = [];
  for (let i = 0; i < SLOTS_PER_WEEK; i++) {
    const day = Math.floor(i / 48);
    const hour = (i % 48) / 2;
    const daily = Math.sin(((hour - 8) / 24) * 2 * Math.PI); // 오후 2시 최고, 새벽 최저
    const noise = Math.sin(i * 1.7 + week) * 0.6;
    let t = baseTemp(week) + 4.5 * daily + noise;
    if (week === 2) t -= hour < 7 || hour > 20 ? 9 : 4; // 꽃샘추위
    if (week === 13 && day < 3) t += hour > 9 && hour < 18 ? 7 : 2; // 폭염 사흘
    let h = 65 - 15 * daily + noise * 3;
    if (week === 15) h = 92 + noise * 2; // 장마 고습
    const sun = Math.max(0, Math.sin(((hour - 6) / 13) * Math.PI));
    temp.push(Math.round(t * 10) / 10);
    humidity.push(Math.round(Math.min(100, h)));
    co2.push(Math.round(455 - 50 * sun + 45 * (1 - sun) * (hour < 7 ? 1 : 0)));
    light.push(Math.round(sun * (week === 15 ? 20_000 : 60_000)));
  }
  return { temp, humidity, co2, light };
}

function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const SAMPLE_WEEKS: WeekData[] = Array.from({ length: TOTAL_WEEKS }, (_, i) => {
  const week = i + 1;
  return {
    week,
    startDate: addDays('2024-03-11', i * 7),
    ...fakeWeek(week),
    event: week === 2 ? COLD_EVENT : week === 13 ? HEAT_EVENT : week === 15 ? HUMID_EVENT : undefined,
  };
});
