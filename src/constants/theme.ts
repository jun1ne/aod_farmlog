/**
 * 팜로그 디자인 값 (기획서 5장 화면 시안 기준: 크림 바탕 + 진한 초록)
 * 색·글꼴·간격은 여기서만 정하고, 화면에서는 이 값을 가져다 씁니다.
 * 원본 시안: https://claude.ai/artifact/N7S1dzDoPgikpYAVp5PfHK
 */

import { Platform } from 'react-native';

/** 단계 표시(맑음·주의·경보) — 이벤트 위험도 등에 사용 */
export type AlertLevel = 'clear' | 'caution' | 'warning';

export const Colors = {
  /** 화면 바탕 (밝은 크림) */
  background: '#F4F1E6',
  /** 카드 바탕 */
  surface: '#FFFFFF',
  /** 연한 베이지 칸 (잠긴 카드, 진행 막대 바탕 등) */
  surfaceMuted: '#ECE7DA',
  inputBackground: '#F4F1E6',
  border: '#E3DCCB',
  borderStrong: '#D8D0BC',
  divider: '#ECE6D8',

  /** 제목·본문 기본 글자 */
  text: '#232A1E',
  textBody: '#3F4536',
  textMuted: '#5E6455',
  textSecondary: '#7A7A6A',
  onPrimary: '#FFFFFF',

  /** 강조색 (진한 초록) — 큰 버튼, 선택된 카드 테두리 */
  primary: '#2F5E2E',
  primaryDark: '#234723',
  /** 선택된 카드 바탕 (연한 초록) */
  primarySoft: '#E4EFDB',

  /** 보조 강조 (주황) — 노동력 점, 이벤트 버튼, 고른 선택지 */
  parent: '#E8A33A',
  parentDark: '#B7781B',
  parentSoft: '#FDF4E2',

  /** 위험 (고온·폭염) */
  danger: '#D9482B',
  dangerDark: '#A9381F',
  dangerSoft: '#FBE7DF',
} as const;

export type ColorName = keyof typeof Colors;

/** 게임 화면 전용 색 (시안 기준) */
export const FarmColors = {
  /** 시작 화면 위쪽 연두 배경 */
  headerGreen: '#D1E3C3',
  /** 진행 막대·활력 막대 */
  growth: '#4E9A44',
  /** 결과 화면 요약 칸 */
  resultTile: '#3E7B3A',
  /** 등급 배지 */
  grade: '#F2C94C',
  gradeText: '#4A3410',
  /** 이벤트 화면 바탕 (어두운 갈색) */
  eventBg: '#3A2B20',
  eventCard: '#FFF7EC',
  eventChoice: '#F5EADB',
  /** 결과·좋은 소식 칸 */
  goodSoft: '#E3F0DC',
  goodText: '#2F5E2E',
  /** 센서 칸 */
  temp: '#C2412A',
  tempSoft: '#FBE7DF',
  humid: '#2D5C99',
  humidSoft: '#E2ECF6',
  co2: '#4A4D42',
  co2Soft: '#EDEDE6',
  light: '#8A6A10',
  lightSoft: '#FCF2D9',
  /** 수분·병해 막대 */
  water: '#2F6FB3',
  disease: '#DE8432',
  /** 원인 분석 배지 */
  causeHeat: '#D9482B',
  causeHumid: '#2F6FB3',
  causeWater: '#DE8432',
  causeCold: '#5B6BB5',
  /** 그림 색 */
  soil: '#8B6A45',
  leaf: '#4E9A44',
  stem: '#3A7A33',
  tomatoRed: '#D9452B',
  tomatoOrange: '#E8A33A',
  tomatoGreen: '#9CCB7A',
  /** 병해충 그림: 상한 잎(누런 잎)·병 반점·바이러스 얼룩·해충 */
  leafSick: '#B7B04A',
  leafSpot: '#6E4423',
  leafMottle: '#E3DC86',
  pestBug: '#3B3A2E',
  glass: '#EAF2F4',
  frame: '#7FA8B8',
} as const;

/** 예보 단계별 색 (경보·주의·맑음) */
export const LevelStyle: Record<AlertLevel, { label: string; background: string; text: string }> = {
  warning: { label: '경보', background: '#F6E3DE', text: '#A84E3D' },
  caution: { label: '주의', background: '#F8ECD6', text: '#A8701A' },
  clear: { label: '맑음', background: '#E9EEDF', text: '#6B7C4B' },
};

/** 날씨 아이콘 동그라미 색 (동그라미를 꽉 채우고 아이콘은 흰색) */
export const LevelIconColor: Record<AlertLevel, string> = {
  warning: '#B65D4B',
  caution: '#E09E33',
  clear: '#8A9C68',
};

/**
 * 글꼴: IBM Plex Sans KR (루트 레이아웃에서 불러옴)
 * 굵기마다 글꼴 이름이 따로 있어서 fontWeight 대신 이 이름을 씁니다.
 */
export const FontFamily = {
  regular: 'IBMPlexSansKR_400Regular',
  medium: 'IBMPlexSansKR_500Medium',
  semibold: 'IBMPlexSansKR_600SemiBold',
  bold: 'IBMPlexSansKR_700Bold',
} as const;

export type FontWeightName = keyof typeof FontFamily;

export const Spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const Radius = {
  sm: 8,
  md: 10,
  lg: 12,
  card: 18,
  cardLarge: 18,
  pill: 999,
} as const;

/** 카드 그림자 (시안의 아주 옅은 갈색 그림자) */
export const CardShadow = {
  boxShadow: '0 1px 3px rgba(90, 50, 20, 0.08)',
} as const;

/** 손가락으로 누르기 좋은 최소 높이 */
export const TouchMin = 44;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
