/**
 * 우리가족 건강백서 디자인 값 (앱 디자인 v2 "크림 + 청남색" 기준, 11-19 확정)
 * 색·글꼴·간격은 여기서만 정하고, 화면에서는 이 값을 가져다 씁니다.
 * 원본 시안: https://claude.ai/artifact/EvMgNcoaaywJLnbwAi5u2D (이전 시안 1: MLXxAiBAmKGc8o6fyoC6qc)
 */

import { Platform } from 'react-native';

/** 단계 표시(맑음·주의·경보) — 이벤트 위험도 등에 사용 */
export type AlertLevel = 'clear' | 'caution' | 'warning';

export const Colors = {
  /** 화면 바탕 (밝은 크림) */
  background: '#FCFAF5',
  /** 카드·탭바 바탕 */
  surface: '#FFFFFF',
  /** 연한 베이지 칸 (세그먼트 바탕, '상세 보기' 알약, 실내 태그 등) */
  surfaceMuted: '#EFE5DC',
  /** 카드 안 입력칸 바탕 */
  inputBackground: '#FCFAF5',
  border: '#EDE5D9',
  borderStrong: '#E5DED3',
  divider: '#F2ECE3',

  /** 제목·본문 기본 글자 */
  text: '#2B2418',
  /** 카드 설명 글자 */
  textBody: '#4A4038',
  /** 라벨·비활성 탭 글자 */
  textMuted: '#6E6258',
  /** 안내·캡션 글자 */
  textSecondary: '#7D6E61',
  onPrimary: '#FFFFFF',

  /** 강조색 (짙은 청남색) — 버튼, 링크, 선택된 탭 */
  primary: '#1D4453',
  primaryDark: '#16343F',
  /** 보조 버튼 바탕 */
  primarySoft: '#E3EBEE',

  /** 부모님·어른 일정·태그 (호박빛 갈색) */
  parent: '#9A5F1E',
  parentDark: '#7A4A15',
  parentSoft: '#F3E6D6',

  /** 위험 (응급실, 일요일) — 경보 글씨와 같은 테라코타 */
  danger: '#A84E3D',
  dangerDark: '#8E3F31',
  dangerSoft: '#F6E3DE',
} as const;

export type ColorName = keyof typeof Colors;

/**
 * 가족 구성원별 색 (캘린더 칩·점·일정 꼬리표)
 * 등록 순서대로 하나씩 쓰고, 7번째부터는 다시 처음 색. 모두 흰 바탕에서 글자로 써도 잘 읽히는 진한 색
 */
export const MemberColors = ['#1D4453', '#9A5F1E', '#6B5A8E', '#3E7A7A', '#A0526B', '#5E7038'] as const;

/** 의료 지도 핀 색 (시안 기준) */
export const MapPinColors = {
  clinic: '#1D4453',
  pharmacy: '#D08A2E',
  emergency: '#A84E3D',
  care: '#5B6BB5',
  healthCenter: '#2F6B3A',
  /** 명절 비상진료기관 */
  holiday: '#8A4FA8',
  /** 자동심장충격기 */
  aed: '#0E8A7E',
  /** 내 위치 */
  me: '#2F6FEB',
  /** 지도 자리 바탕·길 */
  ground: '#F1EBE1',
  road: '#FFFDFB',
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
