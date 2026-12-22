/**
 * 창업 시뮬레이터 화면 공통 부품 (담당: 최준원). 화면 시안의 어두운 초록 판과 밝은 판(시안 A)을 오갈 수 있음.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { useSyncExternalStore, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { FontFamily } from '@/constants/theme';

/** 어두운 판 (화면 시안 원래 색) */
const DARK = {
  bg: '#0E1711',
  surface: '#16231A',
  surface2: '#121D15',
  border: '#23382A',
  border2: '#2F4A33',
  /** 버튼 바탕이자 바탕 위 초록 글자 */
  accent: '#9FD27E',
  /** accent 바탕 위 글자 */
  onAccent: '#0E1711',
  text: '#E8EFE4',
  sub: '#B9C9B4',
  mute: '#8FA88A',
  /** 작은 각주 글자 */
  faint: '#76877A',
  dim: '#5C6C5E',
  /** 지난 칸·눌리지 않는 버튼 바탕 */
  track: '#1E2B21',
  /** 꺼진 스위치·점 */
  off: '#3A4A3D',
  offText: '#4A5A4D',
  /** 글자로 쓰는 상태 색 */
  warn: '#F2C94C',
  bad: '#F28B6B',
  heat: '#E8A33A',
  cool: '#8DB6D6',
  good: '#6FAE48',
  /** 밝은 칩 바탕 (두 판 같음, 위 글자는 ink) */
  warnFill: '#F2C94C',
  badFill: '#F28B6B',
  heatFill: '#E8A33A',
  ink: '#0E1711',
  /** 상태 카드 */
  goodBg: '#141F17', goodBd: '#3A5A3F', goodChip: '#1E2B21', goodSub: '#B9C9B4',
  warnBg: '#1C1712', warnBd: '#5A3F20', warnChip: '#3A2A12', warnSub: '#C9B99A',
  badBg: '#1C1412', badBd: '#5A2A20', badChip: '#3A1F18', badSub: '#C9A99A',
  /** 멈춤 카드 안 선택 버튼 */
  badBtn: '#221A15', badBtnBd: '#3A2A22',
  /** 다음 단계 안내 상자 */
  noteBg: '#1F3324', noteText: '#D5E3CF',
  /** 그림: 하늘·땅 */
  skyWarm: '#15261B', skyCool: '#221C15',
  groundTop: '#1C2B1F', groundEmpty: '#22331F', groundEdge: '#2A3E2D', groundFront: '#0F1912', groundSide: '#121D15',
  road: '#26332A', grass: '#3B5A3A', floor: '#203324', soil: '#2B2A1E',
  /** 그림 위에 얹는 반투명 판 */
  overlay: 'rgba(14,23,17,0.78)',
  /** 그래프 밤 띠·지금 선 */
  night: '#0A120D', cursor: '#E8EFE4',
  /** 비닐 온실 그림 */
  glassBack: 'rgba(210,235,215,0.06)', glassBackEdge: 'rgba(210,235,215,0.25)', glassRoofA: 'rgba(225,245,230,0.10)', glassRoofB: 'rgba(225,245,230,0.20)',
  glassFrame: 'rgba(220,240,222,0.45)', glassWall: 'rgba(225,245,230,0.07)', glassWallEdge: 'rgba(220,240,222,0.5)', glassFront: 'rgba(225,245,230,0.12)', glassFrontEdge: 'rgba(230,248,232,0.75)',
};

export type Palette = typeof DARK;
export type ThemeMode = 'dark' | 'light';

/** 밝은 판 (12-14 밝은 모드 시안 A "밝은 온실") */
const LIGHT: Palette = {
  bg: '#F5F3EA',
  surface: '#FFFFFF',
  surface2: '#EEECE1',
  border: '#DDDCCD',
  border2: '#CBCBB8',
  accent: '#2F7A34',
  onAccent: '#FFFFFF',
  text: '#1C2A1F',
  sub: '#4A5A4C',
  mute: '#5F6E62',
  faint: '#67746A',
  dim: '#7A857B',
  track: '#E6E8DA',
  off: '#C9CDBE',
  offText: '#9AA295',
  warn: '#8F6300',
  bad: '#B4412A',
  heat: '#A95E10',
  cool: '#2D6E99',
  good: '#4E9A4A',
  warnFill: '#F2C94C',
  badFill: '#F28B6B',
  heatFill: '#E8A33A',
  ink: '#0E1711',
  goodBg: '#EAF3E2', goodBd: '#B9D6A9', goodChip: '#FFFFFF', goodSub: '#3F5A44',
  warnBg: '#FBF1D6', warnBd: '#E8D49A', warnChip: '#FFFFFF', warnSub: '#5A4B2A',
  badBg: '#FBE9E3', badBd: '#EBC2B5', badChip: '#FFFFFF', badSub: '#5E3A30',
  badBtn: '#FFFFFF', badBtnBd: '#EBC2B5',
  noteBg: '#E3EFD9', noteText: '#24402A',
  skyWarm: '#DDEBF2', skyCool: '#F1E6D3',
  groundTop: '#CFE0C0', groundEmpty: '#D6E4C2', groundEdge: '#B5CBA3', groundFront: '#B4C9A2', groundSide: '#C2D5B0',
  road: '#D9D6C6', grass: '#8DB57E', floor: '#DCE8CF', soil: '#D9CDB0',
  overlay: 'rgba(255,255,255,0.92)',
  night: '#E7E9DC', cursor: '#1C2A1F',
  glassBack: 'rgba(255,255,255,0.35)', glassBackEdge: 'rgba(95,125,104,0.45)', glassRoofA: 'rgba(255,255,255,0.40)', glassRoofB: 'rgba(255,255,255,0.62)',
  glassFrame: 'rgba(95,125,104,0.7)', glassWall: 'rgba(255,255,255,0.35)', glassWallEdge: 'rgba(95,125,104,0.6)', glassFront: 'rgba(255,255,255,0.45)', glassFrontEdge: 'rgba(80,110,90,0.85)',
};

/** 지금 판의 색. 판을 바꾸면 값이 통째로 바뀌므로 화면은 useThemeMode()로 다시 그려야 함 */
export const P: Palette = { ...DARK };

const THEME_KEY = 'farmlog.theme';
let mode: ThemeMode = 'dark';
const listeners = new Set<() => void>();

export function setThemeMode(m: ThemeMode) {
  mode = m;
  Object.assign(P, m === 'light' ? LIGHT : DARK);
  listeners.forEach((l) => l());
  AsyncStorage.setItem(THEME_KEY, m).catch(() => {});
}

// 앱을 켤 때 저장된 판으로
AsyncStorage.getItem(THEME_KEY)
  .then((m) => { if (m === 'light' && mode !== 'light') setThemeMode('light'); })
  .catch(() => {});

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** 화면 맨 위에서 불러 두면 판이 바뀔 때 다시 그림 */
export function useThemeMode() {
  return useSyncExternalStore(subscribe, () => mode, () => mode);
}

/** 밝은 판 ↔ 어두운 판 버튼 (해·달 아이콘) */
export function ThemeToggle({ size = 40 }: { size?: number } = {}) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  const m = useThemeMode();
  const light = m === 'light';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={light ? '어두운 모드로 바꾸기' : '밝은 모드로 바꾸기'}
      onPress={() => setThemeMode(light ? 'dark' : 'light')}
      hitSlop={4}
      style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1, borderColor: P.border2, backgroundColor: P.surface, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={P.text} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        {light ? (
          <Path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        ) : (
          <>
            <Circle cx={12} cy={12} r={4} />
            <Path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        )}
      </Svg>
    </Pressable>
  );
}

type W = 'regular' | 'medium' | 'semibold' | 'bold';

export function T({ children, size = 13, color = P.text, w = 'regular', style, numberOfLines }: {
  children: ReactNode; size?: number; color?: string; w?: W; style?: StyleProp<TextStyle>; numberOfLines?: number;
}) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  return (
    <Text numberOfLines={numberOfLines} style={[{ fontFamily: FontFamily[w], fontSize: size, color, lineHeight: Math.round(size * 1.45) }, style]}>
      {children}
    </Text>
  );
}

/** 이 폭부터 PC 배치(왼쪽 그림 · 오른쪽 설정) */
export const WIDE_AT = 900;
/** PC 배치의 오른쪽 설정 칸 폭 */
export const SIDE_W = 520;
/** 그림 없는 화면의 글 칸 최대 폭 (PC에서 너무 늘어나지 않게) */
const PAGE_MAX = 880;

/**
 * 화면 배치에 맞춘 그림 폭 (12-22 피드백 "옆이 너무 비어 더 크게").
 * 휴대폰: 화면 폭 전부 · PC: 오른쪽 설정 칸을 뺀 나머지, 그림 높이가 화면 높이를 넘지 않게
 * @param ratio 그림 높이 ÷ 폭
 */
export function useArtLayout(ratio: number) {
  const { width, height } = useWindowDimensions();
  const wide = width >= WIDE_AT;
  if (wide) {
    // PC: 왼쪽 칸을 꽉 채움 (12-22 "위아래 여백이 싫다" — 남는 높이는 그림의 하늘·들판을 더 그려 채움)
    const room = width - SIDE_W - 24;
    const artW = Math.round(Math.min(room, 1400));
    return { wide, artW, artH: Math.round(Math.max(artW * ratio, height - 104)) };
  }
  // 휴대폰·좁은 창: 그림이 화면 높이 40%를 넘지 않게
  const artW = Math.round(Math.min(width, 760, (height * 0.42) / ratio));
  return { wide, artW, artH: Math.round(artW * ratio) };
}

/**
 * @param fixed 스크롤해도 움직이지 않는 머리(제목·그림). 휴대폰은 위에 고정, PC는 왼쪽 칸
 */
export function Screen({ children, footer, scroll = true, fixed }: { children: ReactNode; footer?: ReactNode; scroll?: boolean; fixed?: ReactNode }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  const m = useThemeMode();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE_AT;
  const foot = footer ? <View style={[s.footer, { backgroundColor: P.bg }]}>{footer}</View> : null;
  if (fixed) {
    const body = (
      <>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={wide}>{children}</ScrollView>
        {foot}
      </>
    );
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: P.bg }} edges={['top', 'bottom']}>
        <StatusBar style={m === 'light' ? 'dark' : 'light'} />
        {wide ? (
          <View style={{ flex: 1, flexDirection: 'row' }}>
            <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 12 }}>{fixed}</View>
            <View style={{ width: SIDE_W, borderLeftWidth: 1, borderColor: P.border, backgroundColor: P.bg }}>{body}</View>
          </View>
        ) : (
          <>
            <View style={{ borderBottomWidth: 1, borderColor: P.border }}>{fixed}</View>
            {body}
          </>
        )}
      </SafeAreaView>
    );
  }
  const page = { width: '100%' as const, maxWidth: PAGE_MAX, alignSelf: 'center' as const };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: P.bg }} edges={['top', 'bottom']}>
      <StatusBar style={m === 'light' ? 'dark' : 'light'} />
      {scroll ? (
        <ScrollView contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}><View style={page}>{children}</View></ScrollView>
      ) : (
        <View style={[{ flex: 1 }, page]}>{children}</View>
      )}
      {footer ? <View style={[s.footer, page, { backgroundColor: P.bg }]}>{footer}</View> : null}
    </SafeAreaView>
  );
}

export function Header({ step, title, sub, right }: { step: string; title: string; sub?: string; right?: ReactNode }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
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
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  const bd = tone === 'bad' ? P.badBd : tone === 'warn' ? P.warnBd : P.border;
  const bg = tone === 'bad' ? P.badBg : tone === 'warn' ? P.warnBg : P.surface;
  return <View style={[s.card, { borderColor: bd, backgroundColor: bg }, style]}>{children}</View>;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
      <T size={13.5} w="bold">{children}</T>
      {right}
    </View>
  );
}

export function Badge({ children, bg, fg }: { children: ReactNode; bg?: string; fg?: string }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  bg ??= P.accent;
  fg ??= bg === P.accent ? P.onAccent : P.ink;
  return (
    <View style={{ backgroundColor: bg, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2, alignSelf: 'flex-start' }}>
      <T size={10.5} w="bold" color={fg}>{children}</T>
    </View>
  );
}

export function Button({ label, onPress, kind = 'primary', disabled, style }: {
  label: string; onPress?: () => void; kind?: 'primary' | 'ghost'; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  const primary = kind === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      onPress={disabled ? undefined : onPress}
      style={({ pressed }) => [
        s.btn,
        primary ? { backgroundColor: disabled ? P.track : P.accent } : { borderWidth: 1, borderColor: P.border2, backgroundColor: P.surface },
        { opacity: pressed ? 0.85 : 1 },
        style,
      ]}>
      <T size={primary ? 15 : 14} w="bold" color={primary ? (disabled ? P.faint : P.onAccent) : P.text}>{label}</T>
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
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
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
              { borderColor: P.border2, backgroundColor: P.surface2 },
              cols ? { flexBasis: `${100 / cols - 2}%`, flexGrow: 1 } : null,
              on ? { backgroundColor: P.accent, borderColor: P.accent } : null,
              o.disabled ? { opacity: 0.4 } : null,
            ]}>
            <T size={12.5} w={on ? 'bold' : 'medium'} color={on ? P.onAccent : P.text}>{o.label}</T>
            {o.sub ? <T size={10} color={on ? P.onAccent : P.mute}>{o.sub}</T> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 10 }}>
      <View style={{ width: 62, paddingTop: 8 }}><T size={12} color={P.mute}>{label}</T></View>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

/** 작은 수치 칸 */
export function Tile({ name, value, state, color }: { name: string; value: string; state?: string; color?: string }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  color ??= P.text;
  return (
    <View style={[s.tile, { backgroundColor: P.surface2 }]}>
      <T size={10} color={P.mute}>{name}</T>
      <T size={15} w="bold" color={color}>{value}</T>
      {state ? <T size={10} color={color === P.text ? P.mute : color}>{state}</T> : null}
    </View>
  );
}

/** 위험 막대 (주의 40 · 위험 70 눈금) */
export function RiskBar({ name, kind, value }: { name: string; kind: string; value: number }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  const lv = value >= 70 ? ['위험', P.bad] : value >= 40 ? ['주의', P.warn] : ['안전', P.good];
  return (
    <View style={{ marginBottom: 7 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T size={11.5}>{name} <T size={11.5} color={P.faint}>{kind}</T></T>
        <T size={11.5} w="bold" color={lv[1]}>{value} · {lv[0]}</T>
      </View>
      <View style={[s.bar, { backgroundColor: P.bg }]}>
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.min(100, value)}%`, backgroundColor: lv[1], borderRadius: 3 }} />
        <View style={[s.tick, { left: '40%', backgroundColor: P.off }]} />
        <View style={[s.tick, { left: '70%', backgroundColor: P.off }]} />
      </View>
    </View>
  );
}

export const s = StyleSheet.create({
  header: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 6, flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  card: { marginHorizontal: 16, marginTop: 10, borderWidth: 1, borderRadius: 16, padding: 12 },
  btn: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, flex: 1 },
  seg: { minHeight: 40, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  tile: { flex: 1, borderRadius: 10, paddingVertical: 7, paddingHorizontal: 8 },
  bar: { height: 6, marginTop: 3, borderRadius: 3, overflow: 'hidden' },
  tick: { position: 'absolute', top: 0, bottom: 0, width: 1 },
  footer: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8 },
});
