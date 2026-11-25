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
};

const HEAT_EVENT: WeekEvent = {
  id: 'heat-summer',
  kind: 'heat',
  title: '폭염 사흘 연속',
  source: '(예시) 파주 연동온실 실측 · 7월',
  detail: '실제 이 온실은 사흘 내내 한낮에 위험선 가까이 올라갔어요. 노동력 3칸으로 어떻게 버틸까요?',
};

const HUMID_EVENT: WeekEvent = {
  id: 'humid-monsoon',
  kind: 'humid',
  title: '장마철 고습',
  source: '(예시) 파주 단동온실 실측 · 7월',
  detail: '일주일 내내 습도가 90%를 넘었어요. 잿빛곰팡이병이 생기기 좋은 날씨예요.',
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
