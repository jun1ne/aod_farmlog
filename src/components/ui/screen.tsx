import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { BottomTabInset, Colors, MaxContentWidth, Spacing } from '@/constants/theme';

export type ScreenProps = {
  /** 화면 위 작은 강조색 머리말 (예: "가족 건강 캘린더") */
  eyebrow?: string;
  /** 화면 제목 */
  title?: string;
  /** 제목 아래 안내 글 */
  subtitle?: string;
  /** 제목 줄 오른쪽에 둘 것 (예: 가족 편집 버튼) */
  headerRight?: ReactNode;
  /** 아래 탭이 있는 화면이면 true (탭에 가리지 않게 여백을 줌) */
  withTabs?: boolean;
  /** 스크롤 없이 화면에 고정 (지도처럼 직접 배치할 때) */
  fixed?: boolean;
  children?: ReactNode;
};

/** 모든 화면의 바깥 틀: 크림색 바탕 + 안전 영역 + 스크롤 + 제목 */
export function Screen({ eyebrow, title, subtitle, headerRight, withTabs = true, fixed, children }: ScreenProps) {
  const header =
    eyebrow || title || subtitle || headerRight ? (
      <View style={styles.header}>
        <View style={styles.headerText}>
          {eyebrow ? <AppText variant="eyebrow">{eyebrow}</AppText> : null}
          {title ? (
            <AppText variant="title" accessibilityRole="header">
              {title}
            </AppText>
          ) : null}
          {subtitle ? <AppText variant="caption">{subtitle}</AppText> : null}
        </View>
        {headerRight}
      </View>
    ) : null;

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      {fixed ? (
        <View style={styles.fixed}>
          {header}
          {children}
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, withTabs && { paddingBottom: BottomTabInset + Spacing.xxl }]}>
          {header}
          {children}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  fixed: {
    flex: 1,
  },
  content: {
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xxl,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.md,
    marginBottom: Spacing.xs,
  },
  headerText: {
    flex: 1,
    gap: Spacing.xs,
  },
});
