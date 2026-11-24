import { StyleSheet, View, type ViewProps } from 'react-native';

import { CardShadow, Colors, Radius, Spacing } from '@/constants/theme';

export type CardProps = ViewProps & {
  /** 옅은 그림자 (예보 카드처럼 떠 보이게) */
  raised?: boolean;
  /** 안쪽 여백을 좁게 (달력·관광지 카드) */
  compact?: boolean;
};

/** 흰 바탕 둥근 카드 */
export function Card({ raised, compact, style, ...rest }: CardProps) {
  return (
    <View
      style={[styles.card, compact && styles.compact, raised && styles.raised, style]}
      {...rest}
    />
  );
}

/** 카드 안 목록 사이 가는 선 */
export function Divider() {
  return <View style={styles.divider} />;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.card,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  compact: {
    padding: Spacing.md,
  },
  raised: {
    borderRadius: Radius.cardLarge,
    ...CardShadow,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.divider,
  },
});
