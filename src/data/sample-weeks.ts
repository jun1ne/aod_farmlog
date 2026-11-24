import type { WeekData, WeekEvent } from '@/engine';

/**
 * ⚠ 가짜 데이터 — 화면 뼈대 확인용입니다.
 * 박서우가 파주 센서 데이터로 만든 주 단위 JSON이 들어오면 이 파일 대신 그 JSON을 읽습니다.
 */

const SLOTS_PER_WEEK = 7 * 48; // 30분 간격 × 7일
const TOTAL_WEEKS = 20;

const HEAT_EVENT: WeekEvent = {
  id: 'heatwave-2024-08',
  title: '장기 폭염',
  detail: '(예시) 2024-08-09 ~ 08-20, 연동온실 12일 연속 최고 35°C 이상',
  choices: [
    { id: 'shade', label: '차광막을 친다', summary: '온도 최대 4°C ↓, 빛도 줄어듦', cost: 30_000 },
    { id: 'fog', label: '포그 냉방을 돌린다', summary: '4~5°C ↓, 습도 ↑ 병해 주의', cost: 80_000 },
    { id: 'wait', label: '그냥 버틴다', summary: '돈은 안 들지만 착과율 크게 ↓', cost: 0 },
  ],
};

const COLD_EVENT: WeekEvent = {
  id: 'cold-2026-01',
  title: '장기 저온',
  detail: '(예시) 2026-01-20 ~ 02-01, 연동온실 13일 연속 최저 5°C 미만',
  choices: [
    { id: 'curtain', label: '보온 커튼을 친다', summary: '밤 온도 2~3°C ↑', cost: 40_000 },
    { id: 'heat', label: '난방을 더 한다', summary: '확실하지만 연료비가 큼', cost: 120_000 },
    { id: 'wait', label: '그냥 버틴다', summary: '성장이 멈추고 기형과 ↑', cost: 0 },
  ],
};

/** 하루 주기(새벽 저온, 오후 고온) + 주차별 계절 변화를 흉내 낸 가짜 온도 */
function fakeTemps(week: number) {
  const seasonBase = 18 + 8 * Math.sin((week / TOTAL_WEEKS) * Math.PI); // 중간 주차가 가장 더움
  return Array.from({ length: SLOTS_PER_WEEK }, (_, i) => {
    const hour = (i % 48) / 2;
    const daily = 5 * Math.sin(((hour - 8) / 24) * 2 * Math.PI); // 오후 2시쯤 최고
    const spike = week === 8 ? 8 : week === 15 ? -14 : 0;
    return Math.round((seasonBase + daily + spike) * 10) / 10;
  });
}

function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export const SAMPLE_WEEKS: WeekData[] = Array.from({ length: TOTAL_WEEKS }, (_, i) => {
  const week = i + 1;
  return {
    week,
    startDate: addDays('2025-03-10', i * 7),
    temp: fakeTemps(week),
    humidity: Array(SLOTS_PER_WEEK).fill(70),
    co2: Array(SLOTS_PER_WEEK).fill(450),
    light: Array(SLOTS_PER_WEEK).fill(null),
    event: week === 8 ? HEAT_EVENT : week === 15 ? COLD_EVENT : undefined,
  };
});
