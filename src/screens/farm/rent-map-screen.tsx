/**
 * 1-1 임대형 온실 고르기 (담당: 최준원) — 화면 시안 E "떠 있는 땅판" 그대로
 * 시안은 CSS 3D(땅판 rotateX 42° · rotateZ −4° · 원근 1100px)로 그렸는데, 앱에서는 같은 계산을 좌표에 직접 해서 SVG로 그림.
 * 핀은 땅판 위 자리에 서서 화면을 똑바로 봄. 임대료가 공고로 확인된 곳만 "이 온실로 운영 시작"을 누를 수 있음.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, FeGaussianBlur, Filter, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { PROV } from '@/data/rental-map';
import { canPick, isOfficial, RENTAL_FARMS, type RentalFarm } from '@/sim/rental';
import { useFarm } from '@/sim/store';

import { Button, P, Screen, T, useThemeMode } from './ui';

// ── 시안 E의 3D 배치 (시안 390 × 500 지도 칸 기준) ─────────────────────────────
const MAP_W = 390, MAP_H = 500;
const PLANE = { left: 15, top: -48, cx: 180, cy: 285 }; // 땅판 360 × 570, 기울이는 중심 = 가운데
const RX = (42 * Math.PI) / 180, RZ = (-4 * Math.PI) / 180;
const PERSP = 1100, PO = [195, 50]; // 원근 거리, 원근 중심(지도 칸 50% 10%)
const LAND = { ox: 20, oy: 6, s: 0.74 }; // 경계 좌표 → 땅판 좌표
const NUDGE: Record<string, [number, number]> = { 'yeongdong-illite': [9, -6], 'yeongdong-alcheon': [5, 9], 'yeongdong-special': [-7, -2], miryang: [8, 6], 'miryang-valley': [-5, -5] };

/** 땅판 위 점 (x, y, 높이 z) → 화면 점과 원근 배율 */
function proj(x: number, y: number, z = 0): [number, number, number] {
  const dx = x - PLANE.cx, dy = y - PLANE.cy;
  const x1 = dx * Math.cos(RZ) - dy * Math.sin(RZ), y1 = dx * Math.sin(RZ) + dy * Math.cos(RZ);
  const y2 = y1 * Math.cos(RX) - z * Math.sin(RX), z2 = y1 * Math.sin(RX) + z * Math.cos(RX);
  const X = PLANE.left + PLANE.cx + x1, Y = PLANE.top + PLANE.cy + y2, s = PERSP / (PERSP - z2);
  return [PO[0] + (X - PO[0]) * s, PO[1] + (Y - PO[1]) * s, s];
}

/** 경계 경로(M·L·Z) 점마다 땅판에 올려 투영 */
function projPath(d: string, z = 0, mx = 0, my = 0) {
  return d.replace(/(-?\d+\.?\d*) (-?\d+\.?\d*)/g, (_, a, b) => {
    const [X, Y] = proj(LAND.ox + Number(a) * LAND.s + mx, LAND.oy + Number(b) * LAND.s + my, z);
    return `${X.toFixed(1)} ${Y.toFixed(1)}`;
  });
}

const LAND_D = PROV.map((p) => p.d).join('');
// 한 번만 계산 (색만 바뀜)
const SHADOW_D = projPath(LAND_D, -46, 10, 14);
const LAYERS = [8, 7, 6, 5, 4, 3, 2, 1].map((i) => ({ d: projPath(LAND_D, -i * 3.5), c: i > 6 ? '#060B07' : i > 3 ? '#0C1710' : '#132318' }));
const TOP_D = projPath(LAND_D);
const PROV_D = PROV.map((p) => ({ n: p.n, d: projPath(p.d) }));
const PIN_AT = Object.fromEntries(
  RENTAL_FARMS.map((f) => {
    const n = NUDGE[f.id] ?? [0, 0];
    return [f.id, proj(LAND.ox + (f.lng - 125.75) * 100 * LAND.s + n[0], LAND.oy + (38.75 - f.lat) * 125 * LAND.s + n[1])];
  }),
);
const BY_NORTH = RENTAL_FARMS.slice().sort((a, b) => b.lat - a.lat);

const PIN_FILL = { known: '#9FD27E', rep: '#F2C94C', none: '#6B7A6E' };
const pinFill = (f: RentalFarm) => (f.lv === '보도' ? PIN_FILL.rep : isOfficial(f) ? PIN_FILL.known : PIN_FILL.none);

export default function RentMapScreen() {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  useThemeMode();
  const f = useFarm();
  const { width } = useWindowDimensions();
  const W = Math.min(width, 480), k = W / MAP_W;
  const [sel, setSel] = useState(f.plan.rentFarm && RENTAL_FARMS.some((x) => x.id === f.plan.rentFarm) ? f.plan.rentFarm : 'pyeongchang');
  const [unit, setUnit] = useState(f.plan.rentFarm === sel ? (f.plan.rentUnit ?? 0) : 0);
  const farm = RENTAL_FARMS.find((x) => x.id === sel) ?? RENTAL_FARMS[0];
  const u0 = farm.u[unit] ?? farm.u[0];
  const known = isOfficial(farm);
  const pick = (id: string) => { setSel(id); setUnit(0); };

  const provFill = (n: string) => (n === farm.sido ? '#3D6644' : RENTAL_FARMS.some((x) => x.sido === n) ? '#284530' : '#1F3524');
  const lvBg = known ? P.accent : farm.lv === '보도' ? P.warnFill : P.off;
  const lvFg = known ? P.onAccent : farm.lv === '보도' ? P.ink : P.text;

  return (
    <Screen>
      <View style={{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 4, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', zIndex: 2 }}>
        <View>
          <T size={11} w="medium" color={P.mute} style={{ letterSpacing: 1 }}>STEP 1 / 4 · 임대형 온실 고르기</T>
          <T size={21} w="bold">어느 지역 온실을 빌릴까요</T>
        </View>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/farm-design'))} style={{ paddingVertical: 6 }}>
          <T size={12} color={P.mute}>설계로</T>
        </Pressable>
      </View>

      <View style={{ width: W, height: MAP_H * k, alignSelf: 'center' }}>
        <Svg width={W} height={MAP_H * k} viewBox={`0 0 ${MAP_W} ${MAP_H}`} style={{ position: 'absolute' }}>
          <Defs>
            <RadialGradient id="bg" cx="50%" cy="35%" r="50%">
              <Stop offset="0" stopColor={P.surface} />
              <Stop offset="1" stopColor={P.bg} />
            </RadialGradient>
            <Filter id="sb" x="-20%" y="-20%" width="140%" height="140%">
              <FeGaussianBlur stdDeviation={7} />
            </Filter>
            <LinearGradient id="lt" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.16} />
              <Stop offset="0.6" stopColor="#FFFFFF" stopOpacity={0} />
              <Stop offset="1" stopColor="#000000" stopOpacity={0.25} />
            </LinearGradient>
          </Defs>
          <Rect width={MAP_W} height={MAP_H} fill="url(#bg)" />
          {/* 땅판 그림자 · 두께(층층이) · 윗면 */}
          <Path d={SHADOW_D} fill="#000" opacity={0.7} filter="url(#sb)" />
          {LAYERS.map((ly, i) => <Path key={i} d={ly.d} fill={ly.c} stroke={ly.c} strokeWidth={1.1} />)}
          <G>
            {PROV_D.map((p) => <Path key={p.n} d={p.d} fill={provFill(p.n)} stroke="#0F1D13" strokeWidth={1.2} strokeLinejoin="round" />)}
            <Path d={TOP_D} fill="url(#lt)" />
            <Path d={TOP_D} fill="none" stroke="#9FD27E" strokeOpacity={0.35} strokeWidth={0.9} />
          </G>
          {/* 핀이 땅에 닿는 그림자 */}
          {BY_NORTH.map((x) => {
            const [X, Y, s] = PIN_AT[x.id];
            const w = x.id === sel ? 30 : x.u.length ? 22 : 15;
            return <Ellipse key={x.id} cx={X} cy={Y} rx={w * 0.35 * s} ry={3 * s * Math.cos(RX)} fill="rgba(0,0,0,0.6)" />;
          })}
        </Svg>

        {BY_NORTH.map((x, i) => {
          const [X, Y, s] = PIN_AT[x.id];
          const on = x.id === sel;
          const w = (on ? 30 : x.u.length ? 22 : 15) * s * k, hh = (w * 32) / 24, c = pinFill(x);
          const boxW = Math.max(w, 32 * k);
          return (
            <Pressable
              key={x.id}
              accessibilityRole="button"
              accessibilityLabel={`${x.n} ${x.lv}`}
              accessibilityState={{ selected: on }}
              onPress={() => pick(x.id)}
              style={{ position: 'absolute', left: X * k - boxW / 2, top: Y * k - hh, width: boxW, height: hh, alignItems: 'center', justifyContent: 'flex-end', zIndex: on ? 50 : i + 1 }}>
              {on ? (
                <View style={{ position: 'absolute', bottom: hh + 4, alignItems: 'center', width: 160 }} pointerEvents="none">
                  <View style={{ backgroundColor: '#E8EFE4', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, boxShadow: '0 2px 6px rgba(0,0,0,0.5)' }}>
                    <T size={11} w="bold" color="#0E1711">{x.n}</T>
                  </View>
                </View>
              ) : null}
              <Svg width={w} height={hh} viewBox="0 0 24 32" style={{ overflow: 'visible' }}>
                {on ? <Circle cx={12} cy={11.5} r={15} fill={c} opacity={0.3} /> : null}
                <Path d="M12 33.5 C12 33.5 2 19 2 11.5 A10 10 0 0 1 22 11.5 C22 19 12 33.5 12 33.5 Z" fill="rgba(0,0,0,0.35)" />
                <Path d="M12 31 C12 31 2 19 2 11.5 A10 10 0 0 1 22 11.5 C22 19 12 31 12 31 Z" fill={c} stroke={on ? '#FFFFFF' : '#0E1711'} strokeWidth={1.6} />
                <Circle cx={12} cy={11.5} r={4} fill={on ? '#0E1711' : 'rgba(14,23,17,0.55)'} />
              </Svg>
            </Pressable>
          );
        })}

        <View style={{ position: 'absolute', left: 16 * k, bottom: 6 * k, flexDirection: 'row', gap: 12 }} pointerEvents="none">
          {[
            ['공고로 확인', PIN_FILL.known, 9],
            ['보도로만 확인', PIN_FILL.rep, 9],
            ['확인 중 (작은 핀)', '#5C6C5E', 7],
          ].map(([label, color, d]) => (
            <View key={label as string} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={{ width: d as number, height: d as number, borderRadius: 5, backgroundColor: color as string }} />
              <T size={10.5} color={P.sub}>{label as string}</T>
            </View>
          ))}
        </View>
      </View>

      <View style={{ marginHorizontal: 12, marginTop: 0, backgroundColor: P.surface, borderWidth: 1, borderColor: P.border2, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16, gap: 10, boxShadow: '0 -8px 24px rgba(0,0,0,0.35)' }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <T size={17} w="bold">{farm.n}</T>
            <T size={11.5} color={P.mute} style={{ marginTop: 2 }}>{`${farm.sido} · ${farm.kind} · ${farm.crops}`}</T>
          </View>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5, backgroundColor: P.track }}>
              <T size={10.5} w="bold" color={P.sub}>{farm.st}</T>
            </View>
            <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5, backgroundColor: lvBg }}>
              <T size={10.5} w="bold" color={lvFg}>{farm.lv}</T>
            </View>
          </View>
        </View>

        {farm.u.length ? (
          <>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {farm.u.map((u, i) => {
                const on = i === unit;
                return (
                  <Pressable
                    key={u.l}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    onPress={() => setUnit(i)}
                    style={{ minHeight: 32, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: on ? P.accent : P.border2, backgroundColor: on ? P.goodChip : 'transparent', justifyContent: 'center' }}>
                    <T size={12} w="bold" color={on ? P.text : P.sub}>{u.l}</T>
                  </Pressable>
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {[
                ['면적', `${u0.a.toLocaleString()}㎡`],
                ['연 임대료', u0.r],
                ['㎡당 1년', `${u0.p}원`],
              ].map(([name, v]) => (
                <View key={name} style={{ flex: 1, backgroundColor: P.surface2, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10 }}>
                  <T size={10.5} color={P.mute}>{name}</T>
                  <T size={15} w="bold" numberOfLines={1} style={{ letterSpacing: -0.3 }}>{v}</T>
                </View>
              ))}
            </View>
            <T size={11.5} color={P.sub} style={{ lineHeight: 18 }}>{`보증금 ${farm.dep} · ${farm.m}\n기간 ${farm.lease} · 나이 ${farm.age}`}</T>
            {canPick(farm) ? null : (
              <T size={11.5} color={P.warn} style={{ lineHeight: 17 }}>임대료가 보도로만 확인됐어요. 시·군 공고 원문이 나오면 여기서 고를 수 있어요.</T>
            )}
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 4 }}>
              {farm.url ? (
                <Pressable accessibilityRole="link" onPress={() => Linking.openURL(farm.url!)} style={{ paddingVertical: 8 }}>
                  <T size={11.5} w="bold" color={P.accent} style={{ textDecorationLine: 'underline' }}>{`${farm.date} 공고 보기`}</T>
                </Pressable>
              ) : null}
              <Button
                label={canPick(farm) ? '이 온실로 운영 시작 →' : '공고 원문 확인 중'}
                disabled={!canPick(farm)}
                style={{ flex: 1, minHeight: 48 }}
                onPress={() => {
                  f.startFarm({ ...f.plan, mode: 'rent', rentFarm: farm.id, rentUnit: unit });
                  router.replace('/setup');
                }}
              />
            </View>
          </>
        ) : (
          <>
            <T size={12.5} color={P.sub} style={{ lineHeight: 20 }}>{`${farm.st} · 아직 임대료가 적힌 공고를 찾지 못했어요. 시·군 공고가 나오면 여기서 고를 수 있어요.`}</T>
            <Button label="임대료 공고 확인 중" disabled style={{ flex: 0, minHeight: 48 }} />
          </>
        )}
      </View>
      <T size={10} color={P.faint} style={{ marginTop: 8, marginHorizontal: 16 }}>지도 경계: 통계청 시·도 경계(2018), 공공누리 제1유형 · 임대료: 시·군 입주자 모집 공고(스마트팜코리아)</T>
    </Screen>
  );
}
