/**
 * 0 시작 화면 (담당: 최준원) — 화면 시안 "0 시작" 그대로
 * - 처음: 빈 땅(풀·말뚝·깃발·"빈 땅 · 1,000㎡ / 경기 파주" 팻말)과 안내 글
 * - 진행 중: 온실 3동이 땅에서 솟아오르고, 히트펌프·센서, 지금 온실 칩 3개, "내 첫 스마트팜" 카드
 * - 아래 칸 3개: 지난 리포트 · 최저 처음 돈 · 농사 도감
 * - 개발 모드(__DEV__)에서만 "시안 전환" 버튼으로 두 모습을 바꿔 봄 (저장 데이터는 안 바뀜)
 */
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';

import { DEX_CARDS } from '@/data/dex-cards';
import { useGame } from '@/screens/game-store';
import { CROPS, DEFAULT_PLAN, investmentOf, man, won, type FarmPlan } from '@/sim/farm-plan';
import { DEFAULT_SETPOINTS, simulateWeek } from '@/sim/greenhouse';
import { regionOf } from '@/sim/regions';
import { newSeason, runWeek, seasonData, seasonLabel, type TrussView, type WeekResult } from '@/sim/season';
import { useFarm } from '@/sim/store';

import { Button, P, Screen, T, ThemeToggle, useThemeMode } from './ui';

const VW = 390, VH = 380;

/** 시안 Home.dc.html의 geo()를 그대로 옮김 */
function makeGeo() {
  const N = 3, W = 1, L = 2.6, h = 0.45, R = 0.38, X = 3, k = 60, a = 0.866 * k, b = 0.5 * k;
  const cx = 195 - ((X - L) / 2) * a, cy = 190 - ((X + L) * b - (h + R) * k) / 2 + 6;
  const P3 = (x: number, y: number, z: number): [number, number] => [cx + (x - y) * a, cy + (x + y) * b - z * k];
  const f = (n: number) => n.toFixed(1);
  const pt = (p: [number, number]) => `${f(p[0])} ${f(p[1])}`;
  const poly = (ps: [number, number][]) => `M${ps.map(pt).join(' L')} Z`;
  const line = (ps: [number, number][]) => `M${ps.map(pt).join(' L')}`;
  const circ = (p: [number, number], r: number) => `M${f(p[0] - r)} ${f(p[1])} a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0 a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0`;
  const arch = (x0: number, y: number) => {
    const o: [number, number][] = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; o.push(P3(x0 + t * W, y, h + R * Math.sin(Math.PI * t))); }
    return o;
  };
  const box = (x: number, y: number, z: number, w: number, d: number, hh: number) => ({
    top: poly([P3(x, y, z + hh), P3(x + w, y, z + hh), P3(x + w, y + d, z + hh), P3(x, y + d, z + hh)]),
    front: poly([P3(x, y + d, z), P3(x + w, y + d, z), P3(x + w, y + d, z + hh), P3(x, y + d, z + hh)]),
    side: poly([P3(x + w, y, z), P3(x + w, y + d, z), P3(x + w, y + d, z + hh), P3(x + w, y, z + hh)]),
  });
  const m = 0.45, gz = -0.16;
  let grass = '';
  for (let i = 0; i < 46; i++) {
    const x = -m + (((i * 37) % 100) / 100) * (X + 2 * m), y = -m + (((i * 61) % 100) / 100) * (L + 2 * m), p = P3(x, y, 0);
    grass += `M${f(p[0])} ${f(p[1])} l-2 -5 M${f(p[0])} ${f(p[1])} l1 -6 M${f(p[0])} ${f(p[1])} l3 -4 `;
  }
  const corners: [number, number][] = [[0, 0], [X, 0], [X, L], [0, L]];
  let stakes = '';
  const flags = corners.map((c) => {
    const b0 = P3(c[0], c[1], 0), t = P3(c[0], c[1], 0.32);
    stakes += line([b0, t]) + ' ';
    return { x: t[0], y: t[1] };
  });
  const sp = P3(X * 0.5, L + 0.3, 0), st = P3(X * 0.5, L + 0.3, 0.55);
  const bays = [];
  for (let i = 0; i < N; i++) {
    const x0 = i * W, A0 = arch(x0, 0), AL = arch(x0, L);
    let stems = '', fruits = '', roofA = '', roofB = '', frame = '';
    [x0 + 0.28, x0 + 0.72].forEach((rx, ri) => {
      let n = 0;
      for (let y = 0.25; y < L - 0.1; y += 0.3) {
        stems += line([P3(rx, y, 0.02), P3(rx, y, 0.34)]) + ' ';
        if ((n + ri) % 2 === 0) fruits += circ(P3(rx + 0.03, y, 0.13), k * 0.028) + ' ';
        n++;
      }
    });
    for (let s = 0; s < 8; s++) { const q = poly([A0[s], A0[s + 1], AL[s + 1], AL[s]]) + ' '; if (s < 4) roofB += q; else roofA += q; }
    for (let j = 1; j < 6; j++) frame += line(arch(x0, (L * j) / 6)) + ' ';
    frame += line([P3(x0 + 0.5, 0, h + R), P3(x0 + 0.5, L, h + R)]) + ' ' + line([P3(x0, L, 0), P3(x0, L, h)]);
    const base = P3(x0 + 0.5, L, 0);
    bays.push({
      floor: poly([P3(x0, 0, 0), P3(x0 + W, 0, 0), P3(x0 + W, L, 0), P3(x0, L, 0)]),
      back: poly([P3(x0, 0, 0), P3(x0 + W, 0, 0), ...A0.slice().reverse()]),
      front: poly([P3(x0, L, 0), P3(x0 + W, L, 0), ...AL.slice().reverse()]),
      wall: i === N - 1 ? poly([P3(X, 0, 0), P3(X, L, 0), P3(X, L, h), P3(X, 0, h)]) : '',
      stems, fruits, roofA, roofB, frame,
      ox: base[0], oy: base[1], delay: i * 0.2,
    });
  }
  const sen = P3(0.5, L * 0.5, 0.42);
  return {
    ground: {
      top: poly([P3(-m, -m, 0), P3(X + m, -m, 0), P3(X + m, L + m, 0), P3(-m, L + m, 0)]),
      front: poly([P3(-m, L + m, 0), P3(X + m, L + m, 0), P3(X + m, L + m, gz), P3(-m, L + m, gz)]),
      right: poly([P3(X + m, -m, 0), P3(X + m, L + m, 0), P3(X + m, L + m, gz), P3(X + m, -m, gz)]),
    },
    road: poly([P3(-m, L + 0.2, 0.001), P3(X + m, L + 0.2, 0.001), P3(X + m, L + m, 0.001), P3(-m, L + m, 0.001)]),
    grass, plot: poly(corners.map((c) => P3(c[0], c[1], 0))), stakes, flags,
    signPost: line([sp, st]), signX: st[0], signY: st[1] - 14,
    bays, hp: box(X + 0.12, L - 0.42, 0, 0.18, 0.3, 0.24), senX: sen[0], senY: sen[1], stemW: k * 0.085,
  };
}
const GEO = makeGeo();

/** 시간(초)이 흐르는 값. 깃발·점선·구름·솟아오르기에 씀. key가 바뀌면 0부터 다시 */
function useClock(key: string) {
  const [t, setT] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const id = setInterval(() => setT((Date.now() - start) / 1000), 50);
    return () => {
      clearInterval(id);
      setT(0);
    };
  }, [key]);
  return t;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** 시안의 cubic-bezier(.2,.8,.2,1)과 비슷한 감속 */
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);

const TRUSS_WORD: Record<TrussView['state'], string> = {
  '아직': '', '꽃눈': '꽃눈', '꽃 · 착과': '개화', '초록 열매': '열매 키우기', '익는 중': '익는 중', '수확': '수확',
};

/** 개발 모드 "진행 중" 예시: 저장된 판이 없을 때 기본 설계를 1주 실제로 돌린 값 (만든 숫자 아님) */
function demoFarm(): { plan: FarmPlan; results: WeekResult[]; weekIndex: number; totalWeeks: number } {
  const plan = DEFAULT_PLAN;
  const data = seasonData(plan);
  const core = newSeason(plan);
  const r = runWeek(plan, core, 0, simulateWeek(data.weeks[0], 0, plan, DEFAULT_SETPOINTS, data.weather), DEFAULT_SETPOINTS, null);
  return { plan, results: [r.result], weekIndex: 1, totalWeeks: data.weeks.length };
}

function planLine(plan: FarmPlan) {
  if (plan.mode === 'rent') return `임대형 · ${CROPS[plan.crop].name} · ${regionOf(plan.region).name}`;
  const season = CROPS[plan.crop].logic ? seasonLabel(plan) : (CROPS[plan.crop].seasons.find((x) => x.id === plan.season)?.name ?? '');
  return [
    plan.structure === 'multi' ? '연동' : '단동',
    plan.cover === 'glass' ? '유리' : '비닐',
    plan.method === 'hydro' ? '수경' : '토경',
    `${plan.ctl === 'complex' ? '복합' : '단순'} 제어`,
    season,
    `${plan.area.toLocaleString()}㎡`,
  ].join(' · ');
}

export default function HomeScreen() {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  useThemeMode();
  const real = useFarm();
  const { collected } = useGame();
  const { width } = useWindowDimensions();
  const w = Math.min(width, 480);
  const s = w / VW;

  // 개발 모드에서만 바꿔 보는 모습. null이면 저장된 상태를 따름
  const [force, setForce] = useState<'empty' | 'playing' | null>(null);
  const playing = force ? force === 'playing' : real.started;
  const demo = useMemo(() => (playing && !real.started ? demoFarm() : null), [playing, real.started]);
  const farm = demo ? { ...real, ...demo, finished: false } : real;
  const t = useClock(playing ? 'playing' : 'empty');

  const inv = investmentOf(farm.plan);
  const last = farm.results.at(-1);
  const heat = farm.results.reduce((sum, x) => sum + x.heatWon, 0);
  const shown = last?.trusses.filter((x) => x.state !== '아직').at(-1);

  const chips = [
    { name: '실내 온도', v: last?.endTemp != null ? `${last.endTemp.toFixed(1)}℃` : '–', color: last?.endTemp != null && last.endTemp < 10 ? P.bad : P.accent },
    { name: '습도', v: last?.endHumidity != null ? `${Math.round(last.endHumidity)}%` : '–', color: last?.endHumidity != null && last.endHumidity >= 85 ? P.warn : P.accent },
    { name: CROPS[farm.plan.crop].name, v: shown ? `${shown.no}화방 ${TRUSS_WORD[shown.state]}` : '정식', color: P.text },
  ];
  const minOwn = real.reports.length ? Math.min(...real.reports.map((r) => r.own)) : null;
  const menu = [
    { name: '지난 리포트', v: String(real.reports.length), on: real.reports.length > 0 },
    { name: '최저 처음 돈', v: minOwn === null ? '–' : man(minOwn), on: minOwn !== null },
    { name: '농사 도감', v: `${collected.length}/${DEX_CARDS.length}`, on: collected.length > 0 },
  ];
  const weekNow = Math.min(farm.weekIndex + 1, farm.totalWeeks);

  return (
    <Screen
      footer={
        <View style={{ flex: 1, gap: 8 }}>
          {playing ? (
            <>
              <Button
                label={farm.finished ? '리포트 보기' : '이어서 운영하기'}
                onPress={() => {
                  if (demo) { real.startFarm(DEFAULT_PLAN); setForce(null); }
                  router.push(farm.finished ? '/report' : '/setup');
                }}
                style={{ flex: 0, minHeight: 54 }}
              />
              <Button kind="ghost" label="새로 설계하기" onPress={() => router.push('/farm-design')} style={{ flex: 0, minHeight: 46 }} />
            </>
          ) : (
            <Button label="첫 스마트팜 설계하기" onPress={() => router.push('/farm-design')} style={{ flex: 0, minHeight: 54 }} />
          )}
        </View>
      }>
      <View style={{ paddingTop: 8, paddingHorizontal: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View>
          <T size={26} w="bold">팜로그</T>
          <T size={12} color={P.mute}>짓기 전에 먼저 지어 보는 스마트팜</T>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {__DEV__ ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setForce(playing ? 'empty' : 'playing')}
            style={{ minHeight: 32, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderStyle: 'dashed', borderColor: P.goodBd, justifyContent: 'center' }}>
            <T size={11} color={P.mute}>{`시안 전환: ${playing ? '진행 중' : '처음'}`}</T>
          </Pressable>
        ) : null}
          <ThemeToggle />
        </View>
      </View>

      {/* 땅과 온실 (390 × 380 그림을 화면 너비에 맞춤) */}
      <View style={{ width: w, height: VH * s, alignSelf: 'center', marginTop: 6 }}>
        <Svg width={w} height={VH * s} viewBox={`0 0 ${VW} ${VH}`}>
          <G opacity={0.25}>
            <Ellipse cx={((t / 38) % 1) * 550 - 80} cy={54} rx={34} ry={9} fill="#C8D6C2" />
            <Ellipse cx={(((t + 20) / 52) % 1) * 550 - 80} cy={96} rx={24} ry={7} fill="#C8D6C2" />
          </G>
          <Path d={GEO.ground.right} fill={P.groundSide} />
          <Path d={GEO.ground.front} fill={P.groundFront} />
          <Path d={GEO.ground.top} fill={playing ? P.groundTop : P.groundEmpty} stroke={P.groundEdge} strokeWidth={1} />
          <Path d={GEO.road} fill={P.road} />

          {!playing ? (
            <G opacity={clamp01(t / 0.6)}>
              <Path d={GEO.grass} fill="none" stroke={P.grass} strokeWidth={1.6} strokeLinecap="round" />
              <Path d={GEO.plot} fill="rgba(159,210,126,0.06)" stroke={P.accent} strokeWidth={1.4} strokeDasharray="6 4" strokeDashoffset={-((t / 1.2) * 20) % 20} />
              <Path d={GEO.stakes} stroke="#D9C9A3" strokeWidth={2} strokeLinecap="round" />
              {GEO.flags.map((fl, i) => {
                const deg = 4 * Math.sin(((t - i * 0.3) / 2.4) * Math.PI * 2);
                return <Path key={i} d={`M${fl.x.toFixed(1)} ${fl.y.toFixed(1)} l12 4 l-12 4 Z`} fill="#E0573A" transform={`rotate(${deg.toFixed(1)} ${fl.x.toFixed(1)} ${(fl.y + 4).toFixed(1)})`} />;
              })}
              <Path d={GEO.signPost} stroke="#8C7B5A" strokeWidth={2.5} />
            </G>
          ) : (
            <>
              {GEO.bays.map((bay, i) => {
                const p = easeOut(clamp01((t - bay.delay) / 0.75));
                const sy = 0.1 + 0.9 * p, ty = 40 * (1 - p);
                return (
                  <G key={i} opacity={clamp01((t - bay.delay) / 0.3)} transform={`translate(${bay.ox.toFixed(1)} ${(bay.oy + ty).toFixed(1)}) scale(1 ${sy.toFixed(3)}) translate(${(-bay.ox).toFixed(1)} ${(-bay.oy).toFixed(1)})`}>
                    <Path d={bay.floor} fill={P.floor} />
                    <Path d={bay.back} fill={P.glassBack} stroke={P.glassBackEdge} strokeWidth={1} />
                    <Path d={bay.stems} fill="none" stroke="#3E7B3A" strokeWidth={GEO.stemW} strokeLinecap="round" />
                    <Path d={bay.fruits} fill="#E0573A" />
                    <Path d={bay.roofA} fill={P.glassRoofA} />
                    <Path d={bay.roofB} fill={P.glassRoofB} />
                    <Path d={bay.frame} fill="none" stroke={P.glassFrame} strokeWidth={1} />
                    {bay.wall ? <Path d={bay.wall} fill={P.glassWall} stroke={P.glassWallEdge} strokeWidth={1} /> : null}
                    <Path d={bay.front} fill={P.glassFront} stroke={P.glassFrontEdge} strokeWidth={1.2} />
                  </G>
                );
              })}
              <G opacity={clamp01((t - 0.9) / 0.5)}>
                <Path d={GEO.hp.top} fill="#DCE4E8" />
                <Path d={GEO.hp.front} fill="#AEBBC2" />
                <Path d={GEO.hp.side} fill="#808E96" />
                <Circle
                  cx={GEO.senX}
                  cy={GEO.senY}
                  r={9 * (0.4 + 1.4 * ((t % 1.8) / 1.8))}
                  fill="none"
                  stroke={P.accent}
                  strokeWidth={1.5}
                  opacity={0.9 * (1 - (t % 1.8) / 1.8)}
                />
              </G>
            </>
          )}
        </Svg>

        {!playing ? (
          <>
            <View style={{ position: 'absolute', left: GEO.signX * s - 60, top: GEO.signY * s - 18, width: 120, alignItems: 'center' }}>
              <View style={{ backgroundColor: '#E8DFC6', borderWidth: 2, borderColor: '#8C7B5A', borderRadius: 4, paddingHorizontal: 8, paddingVertical: 3, alignItems: 'center' }}>
                <T size={11} w="bold" color="#4A3F2A" style={{ lineHeight: 14 }}>빈 땅 · 1,000㎡</T>
                <T size={10} w="medium" color="#4A3F2A" style={{ lineHeight: 13 }}>경기 파주</T>
              </View>
            </View>
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 18 }}>
              <T size={13} color={P.sub} style={{ textAlign: 'center' }}>아직 지은 스마트팜이 없어요</T>
            </View>
          </>
        ) : (
          <View style={{ position: 'absolute', left: 16, right: 16, bottom: 6, flexDirection: 'row', gap: 6, opacity: clamp01((t - 1) / 0.5) }}>
            {chips.map((c) => (
              <View key={c.name} style={{ flex: 1, backgroundColor: P.overlay, borderWidth: 1, borderColor: P.border, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 8 }}>
                <T size={10} color={P.mute}>{c.name}</T>
                <T size={14} w="bold" color={c.color} numberOfLines={1}>{c.v}</T>
              </View>
            ))}
          </View>
        )}
      </View>

      <View style={{ paddingTop: 14, paddingHorizontal: 16, gap: 10 }}>
        {playing ? (
          <View style={{ backgroundColor: P.surface, borderWidth: 1, borderColor: P.border2, borderRadius: 16, padding: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <T size={15} w="bold">내 첫 스마트팜</T>
              <T size={12} w="bold" color={P.accent}>{farm.finished ? '작기 끝' : `${weekNow}주차 / ${farm.totalWeeks}주`}</T>
            </View>
            <T size={12} color={P.sub} style={{ marginTop: 3 }}>{planLine(farm.plan)}</T>
            <View style={{ height: 6, backgroundColor: P.bg, borderRadius: 3, marginTop: 10, overflow: 'hidden' }}>
              <View style={{ width: `${Math.round((100 * Math.min(farm.weekIndex, farm.totalWeeks)) / farm.totalWeeks)}%`, height: '100%', backgroundColor: P.accent, borderRadius: 3 }} />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
              <T size={11} color={P.mute}>{`지금까지 난방비 약 ${won(heat)}`}</T>
              <T size={11} color={P.mute}>{farm.plan.mode === 'rent' ? `연 임대료 ${man(inv.rentYear ?? 0)}` : `처음 투자 ${man(inv.total)}`}</T>
            </View>
          </View>
        ) : (
          <View style={{ backgroundColor: P.surface, borderWidth: 1, borderColor: P.border, borderRadius: 16, padding: 14 }}>
            <T size={13} color={P.sub} style={{ lineHeight: 21 }}>
              온실 종류·면적·장비를 골라 직접 짓거나 빌려 보고, 실제 파주 온실 날씨로 한 작기를 운영해 봐요. 끝나면{' '}
              <T size={13} w="bold" style={{ lineHeight: 21 }}>처음에 필요한 돈과 회수 기간</T>을 알려 드려요.
            </T>
          </View>
        )}
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {menu.map((m) => (
            <View key={m.name} style={{ flex: 1, backgroundColor: P.surface2, borderWidth: 1, borderColor: P.border, borderRadius: 12, padding: 10, alignItems: 'center' }}>
              <T size={16} w="bold" color={m.on ? P.text : P.dim}>{m.v}</T>
              <T size={11} color={P.mute} style={{ marginTop: 2 }}>{m.name}</T>
            </View>
          ))}
        </View>
      </View>
    </Screen>
  );
}
