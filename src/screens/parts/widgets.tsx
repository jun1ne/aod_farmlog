import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { Colors, Radius, Spacing } from '@/constants/theme';

import { MentorFace } from './farm-art';
import type { MentorMood } from '@/engine';

/** 큰 버튼 (시안의 "농사 시작하기", "다음 주로", "이렇게 하기") */
export function GameButton({
  label,
  onPress,
  color = Colors.primary,
  textColor = Colors.onPrimary,
  outline,
  disabled,
}: {
  label: string;
  onPress?: () => void;
  color?: string;
  textColor?: string;
  outline?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        outline ? { borderWidth: 2, borderColor: color, backgroundColor: Colors.surface } : { backgroundColor: color },
        disabled && { opacity: 0.4 },
        pressed && { opacity: 0.8 },
      ]}>
      <AppText style={[styles.buttonText, { color: outline ? color : textColor }]}>{label}</AppText>
    </Pressable>
  );
}

/** 처음 화면으로 가는 작은 버튼 (모든 게임 화면 위쪽). 진행 중인 판은 지워지지 않아 시작 화면에서 이어 할 수 있음 */
export function HomeButton({ light }: { light?: boolean }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="처음 화면으로"
      onPress={() => router.dismissTo('/classic')}
      hitSlop={8}
      style={({ pressed }) => [styles.home, light && styles.homeLight, pressed && { opacity: 0.7 }]}>
      <AppText weight="semibold" style={{ fontSize: 14, color: light ? Colors.onPrimary : Colors.primary }}>
        ⌂ 처음으로
      </AppText>
    </Pressable>
  );
}

/** 고르는 카드 (작물·온실·연도). 잠긴 카드는 점선 테두리 */
export function SelectCard({
  title,
  sub,
  selected,
  locked,
  filled,
  footer,
  art,
  onPress,
}: {
  title: string;
  /** 제목 위 그림 (예: 온실 모양) */
  art?: ReactNode;
  sub?: string;
  /** sub 아래 한 줄 더 (시작 화면 난이도 별 등) */
  footer?: React.ReactNode;
  selected?: boolean;
  locked?: boolean;
  /** 선택 시 진한 초록으로 꽉 채우기 (연도 버튼) */
  filled?: boolean;
  onPress?: () => void;
}) {
  const filledOn = filled && selected;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected, disabled: !!locked }}
      disabled={locked}
      onPress={onPress}
      style={[
        styles.select,
        selected && !filled && styles.selectOn,
        filledOn && styles.selectFilled,
        locked && styles.selectLocked,
      ]}>
      {art}
      <AppText
        weight="bold"
        style={[styles.selectTitle, locked && { color: Colors.textSecondary }, filledOn && { color: Colors.onPrimary }]}>
        {title}
      </AppText>
      {sub ? (
        <AppText variant="caption" style={[{ textAlign: 'center' }, locked && { color: Colors.textSecondary }]}>
          {sub}
        </AppText>
      ) : null}
      {footer}
    </Pressable>
  );
}

/** 노동력 점 (남은 칸은 주황, 쓴 칸은 회색) */
export function LaborDots({ left, total }: { left: number; total: number }) {
  return (
    <View style={styles.dots}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[styles.dot, { backgroundColor: i < left ? Colors.parent : Colors.surfaceMuted }]} />
      ))}
    </View>
  );
}

/** 가로 막대 (진행·활력·수분·병해) */
export function Bar({ ratio, color, height = 10 }: { ratio: number; color: string; height?: number }) {
  return (
    <View style={[styles.barBg, { height, borderRadius: height / 2 }]}>
      <View
        style={{
          width: `${Math.max(0, Math.min(1, ratio)) * 100}%`,
          height,
          borderRadius: height / 2,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

/** 이름 + 값 + 막대 한 줄 (작물 상태) */
export function MeterRow({ label, value, ratio, color }: { label: string; value: string; ratio: number; color: string }) {
  return (
    <View style={{ gap: Spacing.xs }}>
      <View style={styles.between}>
        <AppText variant="body" style={{ color: Colors.text }}>
          {label}
        </AppText>
        <AppText variant="body" weight="bold" style={{ color: Colors.text }}>
          {value}
        </AppText>
      </View>
      <Bar ratio={ratio} color={color} />
    </View>
  );
}

/** 센서 칸 (온도·습도·CO2·광량) */
export function SensorTile({
  label,
  value,
  note,
  color,
  background,
}: {
  label: string;
  value: string;
  note: string;
  color: string;
  background: string;
}) {
  return (
    <View style={[styles.sensor, { backgroundColor: background }]}>
      <AppText variant="caption" style={{ color }}>
        {label}
      </AppText>
      <AppText weight="bold" style={[styles.sensorValue, { color }]} adjustsFontSizeToFit numberOfLines={1}>
        {value}
      </AppText>
      <AppText variant="tiny" style={{ color }}>
        {note}
      </AppText>
    </View>
  );
}

/** 할 일 카드 (2열 격자) */
export function ActionTile({
  label,
  hint,
  cost,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  hint: string;
  /** 금액 글 (예: "처음 설치 130만 원") */
  cost?: string;
  selected?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.action, selected && styles.actionOn, disabled && !selected && { opacity: 0.45 }]}>
      <AppText weight="bold" style={styles.actionTitle}>
        {label}
      </AppText>
      <AppText variant="caption">{hint}</AppText>
      {cost ? (
        <AppText variant="caption" weight="bold" style={{ color: Colors.text }}>
          {cost}
        </AppText>
      ) : null}
    </Pressable>
  );
}

/** 멘토 말풍선 */
/** 멘토 박 농부 말풍선. mood: 편안 / 걱정 / 놀람 (병해충 위험 단계) — 얼굴색·말풍선 테두리·이름 옆 표시가 같이 바뀜 */
const MOOD_BUBBLE: Record<MentorMood, { border: string; bg: string; tag: string; tagColor: string }> = {
  calm: { border: '#EED9A8', bg: Colors.parentSoft, tag: '', tagColor: Colors.text },
  worried: { border: '#E8B931', bg: '#FFF6D8', tag: '조심!', tagColor: '#8A6100' },
  alarmed: { border: '#E0503A', bg: '#FDE6E1', tag: '위험!', tagColor: '#B3311C' },
};

export function MentorBubble({ text, mood = 'calm' }: { text: string; mood?: MentorMood }) {
  const m = MOOD_BUBBLE[mood];
  return (
    <View style={styles.mentorRow}>
      <MentorFace mood={mood} />
      <View style={[styles.bubble, { borderColor: m.border, backgroundColor: m.bg }]}>
        <AppText variant="body" style={{ color: Colors.text, lineHeight: 23 }}>
          <AppText weight="bold" style={{ color: Colors.text }}>
            멘토 박 농부
          </AppText>
          {m.tag ? (
            <AppText weight="bold" style={{ color: m.tagColor }}>
              {' '}
              {m.tag}
            </AppText>
          ) : null}
          {' · '}
          {text}
        </AppText>
      </View>
    </View>
  );
}

/** 흰 카드 (시안의 둥근 모서리 + 베이지 테두리) */
export function Panel({ children, style }: { children: React.ReactNode; style?: object }) {
  return <View style={[styles.panel, style]}>{children}</View>;
}

export const sharedStyles = StyleSheet.create({
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', gap: Spacing.sm },
  sectionLabel: { fontSize: 15, color: Colors.textMuted },
});

const styles = StyleSheet.create({
  between: sharedStyles.between,
  button: {
    minHeight: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  buttonText: { fontSize: 18, fontFamily: 'IBMPlexSansKR_600SemiBold' },
  home: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  homeLight: { borderColor: 'rgba(255,255,255,0.35)', backgroundColor: 'rgba(255,255,255,0.12)' },
  select: {
    flex: 1,
    minHeight: 64,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  selectOn: { borderColor: Colors.primary, borderWidth: 3 },
  selectFilled: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  selectLocked: { borderStyle: 'dashed', backgroundColor: Colors.surfaceMuted, borderColor: Colors.borderStrong },
  selectTitle: { fontSize: 17, color: Colors.text },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 16, height: 16, borderRadius: 8 },
  barBg: { width: '100%', backgroundColor: Colors.surfaceMuted, overflow: 'hidden' },
  sensor: {
    flex: 1,
    borderRadius: Radius.lg,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xs,
    alignItems: 'center',
    gap: 2,
  },
  sensorValue: { fontSize: 22, lineHeight: 30 },
  action: {
    flexBasis: '47%',
    flexGrow: 1,
    padding: Spacing.lg,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: Spacing.xs,
  },
  actionOn: { borderColor: Colors.primary, borderWidth: 3, backgroundColor: Colors.primarySoft },
  actionTitle: { fontSize: 17, color: Colors.text },
  mentorRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
  bubble: {
    flex: 1,
    padding: Spacing.lg,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#EED9A8',
    backgroundColor: Colors.parentSoft,
  },
  panel: {
    padding: Spacing.lg,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: Spacing.md,
  },
});

