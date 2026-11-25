import { hoursWhere } from './apply-week';
import type { WeekData } from './types';

/**
 * 멘토 "박 농부" 조언 고르기
 * ⚠ 임시 규칙. 조언 문구와 고르는 조건은 박서우가 판정 규칙(6.2)에 맞춰 다듬음
 */
export function getAdvice(week: WeekData): string {
  const hot = hoursWhere(week.temp, (t) => t >= 30);
  const cold = hoursWhere(week.temp, (t) => t <= 10);
  const humid = hoursWhere(week.humidity, (h) => h >= 90);

  if (hot >= 10) return '낮 온도가 30도를 넘으면 꽃가루가 약해져서 열매가 잘 안 맺혀요. 이번 주는 온도부터 잡아요.';
  if (cold >= 10) return '밤 온도가 10도 아래로 내려가면 성장이 느려져요. 보온 커튼을 생각해 봐요.';
  if (humid >= 30) return '습도가 높으면 잿빛곰팡이병이 잘 생겨요. 환기 타이밍을 챙겨요.';
  return '온도가 알맞아요. 곁순을 따 주면 영양이 열매로 가요.';
}

/** 주차로 본 생육 단계 (20주 기준, 임시) */
export function growthStage(week: number) {
  if (week <= 3) return '정식기';
  if (week <= 8) return '생장기';
  if (week <= 11) return '개화기';
  if (week <= 16) return '착과기';
  return '수확기';
}
