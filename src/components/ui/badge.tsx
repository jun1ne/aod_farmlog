import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Colors, LevelStyle, Radius, Spacing } from '@/constants/theme';
import type { AlertLevel } from '@/constants/theme';

/** 예보 단계 표시 (경보·주의·맑음) */
export function LevelBadge({ level }: { level: AlertLevel }) {
  const s = LevelStyle[level];
  return (
    <View style={[styles.level, { backgroundColor: s.background }]}>
      <AppText variant="caption" weight="bold" style={{ color: s.text }}>
        {level === 'warning' ? '! ' : ''}
        {s.label}
      </AppText>
    </View>
  );
}

type TagTone = 'primary' | 'parent' | 'danger' | 'neutral' | 'outline';

const tones: Record<TagTone, { background: string; text: string; border?: string }> = {
  /** 아이 관련, 야외 */
  primary: { background: Colors.primarySoft, text: Colors.primaryDark },
  /** 부모님 관련, 공공심야약국 */
  parent: { background: Colors.parentSoft, text: Colors.parentDark },
  /** 응급실 병상 */
  danger: { background: Colors.dangerSoft, text: Colors.dangerDark },
  /** 실내 */
  neutral: { background: Colors.surfaceMuted, text: Colors.textBody },
  /** 편의시설 (수유실, 경사로 등) */
  outline: { background: 'transparent', text: Colors.textBody, border: Colors.border },
};

/** 작은 꼬리표 */
export function Tag({ label, tone = 'primary', bold = true }: { label: string; tone?: TagTone; bold?: boolean }) {
  const t = tones[tone];
  return (
    <View
      style={[
        styles.tag,
        { backgroundColor: t.background },
        t.border ? { borderWidth: 1, borderColor: t.border } : null,
      ]}>
      <AppText variant="tiny" weight={bold && tone !== 'outline' ? 'bold' : 'regular'} style={{ color: t.text }}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  level: {
    paddingVertical: Spacing.xs,
    paddingHorizontal: 10,
    borderRadius: Radius.lg,
  },
  tag: {
    alignSelf: 'flex-start',
    paddingVertical: Spacing.xxs,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.md,
  },
});
