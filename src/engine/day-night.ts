/**
 * 낮·밤 시간대 (12-22, 모든 판정이 같은 시간대를 쓰도록 한 곳에 모음)
 *
 * 밤 = 18시 ~ 다음 날 6시, 낮 = 6시 ~ 18시.
 * 예전에는 파일마다 달랐음: 생육·카드 낮 7~19시, 내 온실(greenhouse.ts) 밤 18~7시, 병해충 밤 18~6시.
 * 18~6시는 병해충 로직이 쓰던 값에 맞춘 것 (게임 설정값: 해 뜨고 지는 시각은 계절마다 달라 정해진 근거는 없음).
 */
export const DAY_START_HOUR = 6;
export const NIGHT_START_HOUR = 18;

/** 시각(0~24, 30분 칸이면 0.5 단위)이 밤인가 */
export function isNightHour(hour: number) {
  const h = ((hour % 24) + 24) % 24;
  return h >= NIGHT_START_HOUR || h < DAY_START_HOUR;
}
