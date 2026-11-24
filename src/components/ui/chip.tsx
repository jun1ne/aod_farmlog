import { Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Colors, Radius, Spacing } from '@/constants/theme';

/**
 * 선택했을 때 모양
 * soft: 연한 청회색 (캘린더 가족 고르기, 프로필 관계)
 * solid: 청남색 (나들이 조건)
 * dark: 청남색 (지도 필터, 동네 고르기)
 */
type SelectedLook = 'soft' | 'solid' | 'dark';

export type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  look?: SelectedLook;
  disabled?: boolean;
};

/** 눌러서 고르는 둥근 버튼 */
export function Chip({ label, selected, onPress, look = 'soft', disabled }: ChipProps) {
  const on = selected ? selectedLooks[look] : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.chip,
        on?.box,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}>
      <AppText
        variant="body"
        weight={selected ? 'semibold' : 'regular'}
        style={[styles.text, { color: on?.text ?? (disabled ? Colors.textSecondary : Colors.text) }]}>
        {label}
      </AppText>
    </Pressable>
  );
}

const selectedLooks: Record<SelectedLook, { box: object; text: string }> = {
  soft: {
    box: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
    text: Colors.primaryDark,
  },
  solid: { box: { borderColor: Colors.primary, backgroundColor: Colors.primary }, text: Colors.onPrimary },
  dark: { box: { borderColor: Colors.primary, backgroundColor: Colors.primary }, text: Colors.onPrimary },
};

const styles = StyleSheet.create({
  chip: {
    minHeight: 36,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontSize: 13,
  },
  disabled: {
    borderStyle: 'dashed',
    borderColor: Colors.borderStrong,
    backgroundColor: 'transparent',
  },
  pressed: {
    opacity: 0.75,
  },
});
