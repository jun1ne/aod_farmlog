/**
 * 1-1 임대형: 임대료 계산 + 실제 공고 사이에 놓기 (담당: 최준원) — 12-15 화면 시안 J 그대로
 * 고른 지역(온실 기록 4곳)의 도 ㎡당 농작물수입 × 1/10 × 면적으로 1년 임대료를 내고(src/sim/rental.ts),
 * 실제 모집 공고의 ㎡당 임대료를 가로 눈금(10배씩)에 점으로 찍어 내 값이 어디쯤인지 보여 줌. 같은 도 공고는 원문 바로 가기.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import Svg, { Circle, G, Line, Rect, Text as SvgText } from 'react-native-svg';

import { FontFamily } from '@/constants/theme';
import { RENT_NOTICES, rentRangeOf, rentRateOf } from '@/sim/rental';
import { REGIONS, farmOf } from '@/sim/regions';
import { useFarm } from '@/sim/store';

import { Button, P, Screen, T, ThemeToggle, useThemeMode } from './ui';

const LO = Math.log10(100), HI = Math.log10(10000), X0 = 30, X1 = 312;
const xOf = (v: number) => X0 + ((Math.log10(v) - LO) / (HI - LO)) * (X1 - X0);
const fmt = (n: number) => Math.round(n).toLocaleString();

function Chip({ label, sub, on, onPress }: { label: string; sub: string; on: boolean; onPress: () => void }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={{ flex: 1, minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: on ? P.accent : P.border, backgroundColor: on ? P.accent : P.surface, alignItems: 'center', justifyContent: 'center' }}>
      <T size={12.5} w="bold" color={on ? P.onAccent : P.sub}>{label}</T>
      <T size={9.5} color={on ? P.onAccent : P.mute}>{sub}</T>
    </Pressable>
  );
}

export default function RentCalcScreen() {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  useThemeMode();
  const f = useFarm();
  const [region, setRegion] = useState(f.plan.region);
  const [area, setArea] = useState(f.plan.area);
  const rate = rentRateOf(region);
  const [lo, hi] = rentRangeOf(region, area);
  const name = farmOf(region).name;
  const isSame = (n: (typeof RENT_NOTICES)[number]) => n.sido === rate.sido || n.near === rate.sido;
  const same = RENT_NOTICES.filter(isSame);
  const bx = xOf(rate.perM2), bx2 = xOf(rate.perM2 * 2);
  const font = { fontFamily: FontFamily.regular };

  return (
    <Screen
      footer={
        <Button
          label="이 조건으로 운영 시작 →"
          style={{ minHeight: 52, flex: 1 }}
          onPress={() => {
            f.startFarm({ ...f.plan, mode: 'rent', region, area, season: region === f.plan.region ? f.plan.season : '0' });
            router.replace('/setup');
          }}
        />
      }>
      <View style={{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 6, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View>
          <T size={11} w="medium" color={P.mute} style={{ letterSpacing: 1 }}>STEP 1 / 4 · 임대형</T>
          <T size={21} w="bold">빌려서 시작하기</T>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/farm-design'))} style={{ paddingVertical: 6 }}>
            <T size={12} color={P.mute}>설계로</T>
          </Pressable>
          <ThemeToggle size={36} />
        </View>
      </View>

      <View style={{ paddingHorizontal: 12, paddingTop: 6, gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T size={11} color={P.mute} style={{ width: 40 }}>지역</T>
          <View style={{ flex: 1, flexDirection: 'row', gap: 4 }}>
            {REGIONS.map((r) => (
              <Chip key={r.id} label={r.name.split(' ').at(-1) ?? r.name} sub={r.name.split(' ')[0]} on={r.id === region} onPress={() => setRegion(r.id)} />
            ))}
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T size={11} color={P.mute} style={{ width: 40 }}>면적</T>
          <View style={{ flex: 1, flexDirection: 'row', gap: 4 }}>
            <Chip label="1,000㎡" sub="약 300평" on={area === 1000} onPress={() => setArea(1000)} />
            <Chip label="3,300㎡" sub="약 1,000평" on={area === 3300} onPress={() => setArea(3300)} />
          </View>
        </View>
      </View>

      <View style={{ marginTop: 14, marginHorizontal: 12, padding: 16, borderRadius: 16, backgroundColor: P.surface2, borderWidth: 1, borderColor: P.border2 }}>
        <T size={12} w="bold" color={P.mute}>{`${name} ${area.toLocaleString()}㎡ · 1년 임대료`}</T>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 2 }}>
          <T size={30} w="bold">{`${fmt(lo)}~${fmt(hi)}`}</T>
          <T size={14} color={P.sub}>만 원</T>
        </View>
        <T size={12} color={P.sub} style={{ marginTop: 4, lineHeight: 19 }}>
          {`${rate.sido} ㎡당 농작물수입 ${fmt(rate.income)}원의 1/10 = `}
          <T size={12} w="bold" style={{ lineHeight: 19 }}>{`㎡당 ${fmt(rate.perM2)}원`}</T>
          . 땅·온실을 따로 치는 곳은 두 배예요.
        </T>
      </View>

      <View style={{ marginTop: 12, marginHorizontal: 12, paddingTop: 14, paddingHorizontal: 12, paddingBottom: 12, borderRadius: 16, backgroundColor: P.surface, borderWidth: 1, borderColor: P.border }}>
        <T size={13} w="bold" style={{ paddingHorizontal: 4 }}>실제 공고 사이에서 내 값</T>
        <T size={11} color={P.mute} style={{ paddingHorizontal: 4, marginTop: 2 }}>㎡당 1년 임대료 · 눈금은 10배씩</T>
        <Svg width="100%" height={RENT_NOTICES.length * 22 + 70} viewBox={`0 0 342 ${RENT_NOTICES.length * 22 + 70}`} style={{ marginTop: 8 }}>
          <Rect x={bx} y={18} width={bx2 - bx} height={RENT_NOTICES.length * 22 + 30} rx={6} fill={P.accent} fillOpacity={0.16} />
          <SvgText x={(bx + bx2) / 2} y={12} textAnchor="middle" fontSize={10.5} fill={P.accent} fontFamily={FontFamily.bold}>{`내 값 ${fmt(rate.perM2)}~${fmt(rate.perM2 * 2)}원`}</SvgText>
          {[100, 1000, 10000].map((v) => (
            <Line key={v} x1={xOf(v)} x2={xOf(v)} y1={18} y2={RENT_NOTICES.length * 22 + 48} stroke={P.border} strokeWidth={1} />
          ))}
          {[100, 1000, 10000].map((v) => (
            <SvgText key={`t${v}`} x={xOf(v)} y={RENT_NOTICES.length * 22 + 64} textAnchor="middle" fontSize={10} fill={P.faint} {...font}>{`${v.toLocaleString()}원`}</SvgText>
          ))}
          {RENT_NOTICES.map((n, i) => {
            const y = 30 + i * 22, cx = xOf(n.perM2), right = cx < 250, mine = isSame(n);
            return (
              <G key={n.id}>
                <Line x1={X0} x2={X1} y1={y} y2={y} stroke={P.track} strokeWidth={1} />
                <Circle cx={cx} cy={y} r={5} fill={n.press ? P.bg : n.cropRule ? P.accent : P.warnFill} stroke={n.press ? P.warn : P.bg} strokeWidth={1.5} />
                <SvgText x={right ? cx + 9 : cx - 9} y={y + 3.5} textAnchor={right ? 'start' : 'end'} fontSize={10.5} fill={mine ? P.text : P.mute} fontFamily={mine ? FontFamily.bold : FontFamily.regular}>
                  {`${n.name.replace(' 혁신밸리', '')} ${fmt(n.perM2)}`}
                </SvgText>
              </G>
            );
          })}
        </Svg>
        <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 4, paddingTop: 4, flexWrap: 'wrap' }}>
          {[
            { label: '경작특례', c: P.accent, ring: false },
            { label: '땅·시설값 1%', c: P.warnFill, ring: false },
            { label: '보도만', c: 'transparent', ring: true },
          ].map((l) => (
            <View key={l.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: l.c, borderWidth: l.ring ? 1.5 : 0, borderColor: P.warn }} />
              <T size={10.5} color={P.sub}>{l.label}</T>
            </View>
          ))}
        </View>
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: 16, paddingHorizontal: 20, paddingBottom: 6 }}>
        <T size={14} w="bold">{`${rate.sido} 공고 바로 가기`}</T>
        <T size={11} color={P.mute}>{`${same.length}곳`}</T>
      </View>
      <View style={{ paddingHorizontal: 12, gap: 6 }}>
        {same.map((n) => (
          <Pressable
            key={n.id}
            accessibilityRole="link"
            disabled={!n.url}
            onPress={() => n.url && Linking.openURL(n.url)}
            style={{ minHeight: 48, backgroundColor: P.surface2, borderWidth: 1, borderColor: P.border2, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <T size={13.5} w="bold">{n.name + (n.near ? ` (${n.sido} · ${n.near} 값 사용)` : '')}</T>
              <T size={11} color={P.mute}>{`${n.method} · ㎡당 ${n.perM2Text}원 · ${n.status}`}</T>
            </View>
            <T size={12} w="bold" color={P.accent}>{`${n.press ? '보도' : '공고 원문'} ↗`}</T>
          </Pressable>
        ))}
        {same.length === 0 ? (
          <View style={{ paddingVertical: 10, paddingHorizontal: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: P.border2, borderRadius: 12 }}>
            <T size={12} color={P.sub} style={{ lineHeight: 19 }}>{`${rate.sido}에는 임대료가 나온 공고가 아직 없어요. 다른 도 공고는 위 그림의 점이에요.`}</T>
          </View>
        ) : null}
      </View>
      <T size={10} color={P.faint} style={{ marginTop: 10, marginHorizontal: 16, lineHeight: 15 }}>
        계산: 2026 지역특화 임대형 스마트팜 사업시행지침(경작특례) · 농작물수입: 국가데이터처 농가경제조사 2025 · 공고: 시·군 입주자 모집 공고(스마트팜코리아). 운영 비용에는 지침 기본값(× 1)을 써요.
      </T>
    </Screen>
  );
}
