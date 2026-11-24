import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { LevelIconColor, LevelStyle, Spacing } from '@/constants/theme';
import type { AlertLevel } from '@/constants/theme';

/** 등급별 날씨 모양: 경보 = 번개 구름, 주의 = 구름, 맑음 = 해 (아이폰은 SF Symbols, 그 밖은 Material Symbols) */
const SYMBOL: Record<AlertLevel, SymbolViewProps['name']> = {
  warning: { ios: 'cloud.bolt.fill', android: 'thunderstorm', web: 'thunderstorm' },
  caution: { ios: 'cloud.fill', android: 'cloud', web: 'cloud' },
  clear: { ios: 'sun.max.fill', android: 'sunny', web: 'sunny' },
};

/**
 * 날씨 아이콘: 등급 색으로 꽉 채운 동그라미 + 흰 아이콘
 * 크기 기준 (디자인 v2): 홈 큰 카드 56 · 구성원 44 · 상세 48 · 범례 20
 */
export function WeatherIcon({ level, size = 44 }: { level: AlertLevel; size?: number }) {
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={LevelStyle[level].label}
      style={[styles.circle, { width: size, height: size, borderRadius: size / 2, backgroundColor: LevelIconColor[level] }]}>
      <SymbolView name={SYMBOL[level]} size={Math.round(size * 0.56)} tintColor="#FFFFFF" />
    </View>
  );
}

/** 아이콘 + 등급 글씨 (예: 번개 구름 + '독감 경보') */
export function WeatherLabel({ level, text, size = 20 }: { level: AlertLevel; text?: string; size?: number }) {
  return (
    <View style={styles.label}>
      <WeatherIcon level={level} size={size} />
      <AppText variant="caption" weight="bold" style={{ color: LevelStyle[level].text }}>
        {text ?? LevelStyle[level].label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
});
