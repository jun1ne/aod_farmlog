import { StyleSheet, Text, type TextProps } from 'react-native';

import { Colors, FontFamily, type ColorName, type FontWeightName } from '@/constants/theme';

/** 시안에 나오는 글자 크기 묶음 */
const variants = StyleSheet.create({
  /** 예보 첫 화면 큰 제목 (24) */
  display: { fontSize: 24, lineHeight: 31, fontFamily: FontFamily.bold },
  /** 화면 제목 (22) */
  title: { fontSize: 22, lineHeight: 30, fontFamily: FontFamily.bold },
  /** 카드 안 사람 이름 등 (17) */
  cardTitle: { fontSize: 17, lineHeight: 24, fontFamily: FontFamily.bold },
  /** 카드 묶음 제목 (15) */
  section: { fontSize: 15, lineHeight: 22, fontFamily: FontFamily.bold },
  /** 화면 위 작은 머리말 (13, 강조색) */
  eyebrow: { fontSize: 13, lineHeight: 18, fontFamily: FontFamily.semibold },
  /** 기본 본문 (14) */
  body: { fontSize: 14, lineHeight: 21, fontFamily: FontFamily.regular },
  /** 입력칸 라벨 (12) */
  label: { fontSize: 12, lineHeight: 17, fontFamily: FontFamily.semibold },
  /** 안내·캡션 (12) */
  caption: { fontSize: 12, lineHeight: 17, fontFamily: FontFamily.regular },
  /** 출처·범례 등 가장 작은 글자 (11) */
  tiny: { fontSize: 11, lineHeight: 15, fontFamily: FontFamily.regular },
});

export type TextVariant = keyof typeof variants;

const defaultColor: Record<TextVariant, ColorName> = {
  display: 'text',
  title: 'text',
  cardTitle: 'text',
  section: 'text',
  eyebrow: 'primary',
  body: 'textBody',
  label: 'textMuted',
  caption: 'textSecondary',
  tiny: 'textSecondary',
};

export type AppTextProps = TextProps & {
  variant?: TextVariant;
  color?: ColorName;
  /** 굵기만 바꾸고 싶을 때 */
  weight?: FontWeightName;
};

/** 앱의 모든 글자는 이 컴포넌트로 씁니다 (글꼴이 자동으로 들어감) */
export function AppText({ variant = 'body', color, weight, style, ...rest }: AppTextProps) {
  return (
    <Text
      style={[
        variants[variant],
        { color: Colors[color ?? defaultColor[variant]] },
        weight && { fontFamily: FontFamily[weight] },
        style,
      ]}
      {...rest}
    />
  );
}
