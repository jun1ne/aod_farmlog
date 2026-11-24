import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Colors, Radius, Spacing } from '@/constants/theme';

type Variant = 'primary' | 'outline' | 'soft';

export type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  /** primary: 청남색 꽉 찬 버튼 / outline: 테두리 버튼 / soft: 연한 청회색 작은 버튼 */
  variant?: Variant;
  /** 큰 버튼 (화면 맨 아래 "다 했어요" 같은 버튼) */
  large?: boolean;
  /** 글자 오른쪽 아이콘 (예: 화살표) */
  trailing?: ReactNode;
  /** 글자를 왼쪽 정렬하고 아이콘을 오른쪽 끝에 (예보 화면 나들이 띠) */
  spread?: boolean;
};

export function Button({
  label,
  variant = 'primary',
  large,
  trailing,
  spread,
  disabled,
  ...rest
}: ButtonProps) {
  const look = looks[variant];
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      style={({ pressed }) => [
        styles.base,
        look.box,
        large && styles.large,
        spread && styles.spread,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
      {...rest}>
      <AppText
        variant="body"
        weight="semibold"
        style={[{ color: look.text }, large && styles.largeText, variant === 'soft' && styles.softText]}>
        {label}
      </AppText>
      {trailing ? <View>{trailing}</View> : null}
    </Pressable>
  );
}

const looks: Record<Variant, { box: object; text: string }> = {
  primary: { box: { backgroundColor: Colors.primary }, text: Colors.onPrimary },
  outline: {
    box: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.primary },
    text: Colors.primaryDark,
  },
  soft: {
    box: {
      backgroundColor: Colors.primarySoft,
      minHeight: 32,
      paddingHorizontal: Spacing.md,
      borderRadius: Radius.pill,
    },
    text: Colors.primaryDark,
  },
};

const styles = StyleSheet.create({
  base: {
    minHeight: 46,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  large: {
    minHeight: 54,
    borderRadius: 14,
  },
  largeText: {
    fontSize: 16,
  },
  softText: {
    fontSize: 12,
  },
  spread: {
    justifyContent: 'space-between',
    borderRadius: Radius.card,
  },
  disabled: {
    opacity: 0.4,
  },
  pressed: {
    opacity: 0.75,
  },
});
