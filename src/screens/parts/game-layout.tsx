import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, MaxContentWidth, Spacing } from '@/constants/theme';

type Props = {
  /** 화면 바탕색 (기본: 크림) */
  background?: string;
  /** 스크롤 맨 위에 꽉 차게 붙는 영역 (시작·결과 화면 머리) */
  hero?: ReactNode;
  children: ReactNode;
  /** 화면 아래 고정 버튼 영역 */
  footer?: ReactNode;
};

/** 게임 화면 공통 틀: 안전 영역 + 스크롤 본문 + 아래 고정 버튼 */
export function GameLayout({ background = Colors.background, hero, children, footer }: Props) {
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: background }]} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {hero}
        <View style={styles.content}>{children}</View>
      </ScrollView>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingBottom: Spacing.xl },
  content: {
    gap: Spacing.lg,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  footer: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.sm,
  },
});
