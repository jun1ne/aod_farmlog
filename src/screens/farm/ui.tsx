/**
 * 창업 시뮬레이터 화면 공통 부품 (담당: 최준원). 화면 시안의 어두운 초록 색을 씀.
 */
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FontFamily } from '@/constants/theme';

export const P = {
  bg: '#0E1711',
  surface: '#16231A',
  surface2: '#121D15',
  border: '#23382A',
  border2: '#2F4A33',
  accent: '#9FD27E',
  text: '#E8EFE4',
  sub: '#B9C9B4',
  mute: '#8FA88A',
  dim: '#5C6C5E',
  warn: '#F2C94C',
  bad: '#F28B6B',
  heat: '#E8A33A',
  cool: '#8DB6D6',
  good: '#6FAE48',
  ink: '#0E1711',
} as const;

type W = 'regular' | 'medium' | 'semibold' | 'bold';

export function T({ children, size = 13, color = P.text, w = 'regular', style, numberOfLines }: {
  children: ReactNode; size?: number; color?: string; w?: W; style?: StyleProp<TextStyle>; numberOfLines?: number;
}) {
  return (
    <Text numberOfLines={numberOfLines} style={[{ fontFamily: FontFamily[w], fontSize: size, color, lineHeight: Math.round(size * 1.45) }, style]}>
      {children}
    </Text>
  );
}

export function Screen({ children, footer, scroll = true }: { children: ReactNode; footer?: ReactNode; scroll?: boolean }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: P.bg }} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      {scroll ? (
        <ScrollView contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}>{children}</ScrollView>
      ) : (
        <View style={{ flex: 1 }}>{children}</View>
      )}
      {footer ? <View style={s.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

export function Header({ step, title, sub, right }: { step: string; title: string; sub?: string; right?: ReactNode }) {
  return (
    <View style={s.header}>
      <View style={{ flex: 1 }}>
        <T size={11} color={P.mute}>{step}</T>
        <T size={21} w="bold">{title}</T>
        {sub ? <T size={12} color={P.mute}>{sub}</T> : null}
      </View>
      {right}
    </View>
  );
}

export function Card({ children, style, tone }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'bad' | 'warn' }) {
  const bd = tone === 'bad' ? '#5A2A20' : tone === 'warn' ? '#4A4520' : P.border;
  const bg = tone === 'bad' ? '#1A1512' : P.surface;
  return <View style={[s.card, { borderColor: bd, backgroundColor: bg }, style]}>{children}</View>;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
      <T size={13.5} w="bold">{children}</T>
      {right}
    </View>
  );
}

export function Badge({ children, bg = P.accent, fg = P.ink }: { children: ReactNode; bg?: string; fg?: string }) {
  return (
    <View style={{ backgroundColor: bg, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2, alignSelf: 'flex-start' }}>
      <T size={10.5} w="bold" color={fg}>{children}</T>
    </View>
  );
}

export function Button({ label, onPress, kind = 'primary', disabled, style }: {
  label: string; onPress?: () => void; kind?: 'primary' | 'ghost'; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const primary = kind === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      onPress={disabled ? undefined : onPress}
      style={({ pressed }) => [
        s.btn,
        primary ? { backgroundColor: disabled ? '#1E2B21' : P.accent } : { borderWidth: 1, borderColor: P.border2 },
        { opacity: pressed ? 0.85 : 1 },
        style,
      ]}>
      <T size={primary ? 15 : 14} w="bold" color={primary ? (disabled ? '#76877A' : P.ink) : P.text}>{label}</T>
    </Pressable>
  );
}

/** 하나만 고르는 칩 묶음 */
export function Segment<V extends string | number | null>({ options, value, onChange, cols }: {
  options: { value: V; label: string; sub?: string; disabled?: boolean }[];
  value: V;
  onChange: (v: V) => void;
  cols?: number;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, disabled: !!o.disabled }}
            onPress={o.disabled ? undefined : () => onChange(o.value)}
            style={[
              s.seg,
              cols ? { flexBasis: `${100 / cols - 2}%`, flexGrow: 1 } : null,
              on ? { backgroundColor: P.accent, borderColor: P.accent } : null,
              o.disabled ? { opacity: 0.4 } : null,
            ]}>
            <T size={12.5} w={on ? 'bold' : 'medium'} color={on ? P.ink : P.text}>{o.label}</T>
            {o.sub ? <T size={10} color={on ? '#24402A' : P.mute}>{o.sub}</T> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 10 }}>
      <View style={{ width: 62, paddingTop: 8 }}><T size={12} color={P.mute}>{label}</T></View>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

/** 작은 수치 칸 */
export function Tile({ name, value, state, color = P.text }: { name: string; value: string; state?: string; color?: string }) {
  return (
    <View style={s.tile}>
      <T size={10} color={P.mute}>{name}</T>
      <T size={15} w="bold" color={color}>{value}</T>
      {state ? <T size={10} color={color === P.text ? P.mute : color}>{state}</T> : null}
    </View>
  );
}

/** 위험 막대 (주의 40 · 위험 70 눈금) */
export function RiskBar({ name, kind, value }: { name: string; kind: string; value: number }) {
  const lv = value >= 70 ? ['위험', P.bad] : value >= 40 ? ['주의', P.warn] : ['안전', P.good];
  return (
    <View style={{ marginBottom: 7 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T size={11.5}>{name} <T size={11.5} color="#76877A">{kind}</T></T>
        <T size={11.5} w="bold" color={lv[1]}>{value} · {lv[0]}</T>
      </View>
      <View style={s.bar}>
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.min(100, value)}%`, backgroundColor: lv[1], borderRadius: 3 }} />
        <View style={[s.tick, { left: '40%' }]} />
        <View style={[s.tick, { left: '70%' }]} />
      </View>
    </View>
  );
}

export const s = StyleSheet.create({
  header: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 6, flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  card: { marginHorizontal: 16, marginTop: 10, borderWidth: 1, borderRadius: 16, padding: 12 },
  btn: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, flex: 1 },
  seg: { minHeight: 40, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: P.border2, backgroundColor: P.surface2, justifyContent: 'center', alignItems: 'center' },
  tile: { flex: 1, backgroundColor: P.surface2, borderRadius: 10, paddingVertical: 7, paddingHorizontal: 8 },
  bar: { height: 6, marginTop: 3, backgroundColor: P.bg, borderRadius: 3, overflow: 'hidden' },
  tick: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: '#3A4A3D' },
  footer: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8, backgroundColor: P.bg },
});
