import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { CardShadow, Colors, Radius } from '@/constants/theme';

export type SegmentedProps<T extends string> = {
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  /** 화면 읽기 프로그램용 이름 (예: "성별") */
  accessibilityLabel?: string;
};

/** 둘 중 하나 고르기 (지도 우리 동네/아버지 동네, 성별 남/여) — 고른 쪽은 청남색으로 꽉 채움 */
export function Segmented<T extends string>({ options, value, onChange, accessibilityLabel }: SegmentedProps<T>) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel} style={styles.group}>
      {options.map((option) => {
        const on = option === value;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(option)}
            style={[styles.item, on && styles.itemOn]}>
            <AppText
              variant="body"
              weight={on ? 'bold' : 'regular'}
              color={on ? 'onPrimary' : 'primary'}
              style={styles.text}>
              {option}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: Radius.lg,
    backgroundColor: Colors.primarySoft,
  },
  item: {
    flex: 1,
    minHeight: 38,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemOn: {
    backgroundColor: Colors.primary,
    ...CardShadow,
  },
  text: {
    fontSize: 13,
  },
});
