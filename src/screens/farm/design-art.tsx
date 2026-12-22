/**
 * 설계 화면 온실 그림 (담당: 최준원) — 화면 시안 "1 새 스마트팜 설계"의 솟아오르기·장비 내려앉기를 그대로 옮김
 * 방식·면적·온실·피복·재배·장비·작물·작형을 바꾸면 온실이 다시 솟아오르고 장비가 차례로 내려앉음.
 * 12-22: 온실 모양·작물은 운영 화면과 같은 그림(house-geo.ts)으로 — 줄기·잎·유인 줄·배지·기초·출입문까지.
 */
import { useMemo } from 'react';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import type { FarmPlan } from '@/sim/farm-plan';

import { houseGeo, plantPaths, shapeOf, VB_H, VB_W, type TrussDot } from './house-geo';
import { P, useThemeMode } from './ui';

export const ART_W = VB_W, ART_H = VB_H;

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);

/** 위에서 내려앉는 장비 (시안 drop 애니메이션: 0.5초, 26px 위에서) */
function Drop({ t, delay, children }: { t: number; delay: number; children: React.ReactNode }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  const p = easeOut(clamp01((t - delay) / 0.5));
  return <G opacity={p} transform={`translate(0 ${(-26 * (1 - p)).toFixed(1)})`}>{children}</G>;
}

/** 왼쪽부터 펼쳐지는 막 (시안 unfold: 0.9초) */
function Unfold({ t, delay, x0, children }: { t: number; delay: number; x0: number; children: React.ReactNode }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  const p = easeOut(clamp01((t - delay) / 0.9));
  return <G opacity={p} transform={`translate(${x0.toFixed(1)} 0) scale(${Math.max(0.001, p).toFixed(3)} 1) translate(${(-x0).toFixed(1)} 0)`}>{children}</G>;
}

const HILL_FAR = 'M0 108 C40 92 70 96 110 86 C150 76 180 92 220 84 C262 76 300 90 340 80 C360 76 380 82 390 80 L390 150 L0 150 Z';
const HILL_NEAR = 'M0 124 C50 112 90 120 140 108 C190 98 230 116 280 106 C320 98 360 112 390 104 L390 160 L0 160 Z';

/**
 * @param t 온실을 다시 세운 뒤 흐른 초 (0부터)
 * @param equipT 장비가 나타나기 시작한 뒤 흐른 초 (음수면 아직 안 보임)
 */
export function DesignArt({ plan, t, equipT, width }: { plan: FarmPlan; t: number; equipT: number; width: number }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  const mode = useThemeMode();
  const shape = shapeOf(plan);
  const key = `${shape.bays}${shape.single}${shape.glass}${shape.hydro}${shape.big}${plan.crop}`;
  const g = useMemo(() => houseGeo(shape, plan.crop), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const plants = useMemo(() => {
    const cr = g.crop;
    const dots: TrussDot[] = [{ color: '#7DB44E', r: cr.r }, { color: cr.fruit, r: cr.r }, { color: '#F2C94C', r: 0.011, flower: true }];
    return g.bays.map((_, i) => plantPaths(g, 1, dots, { bay: i }));
  }, [g]);
  const rent = plan.mode === 'rent';
  // 고른 장비만 그림 (임대형은 다 갖춘 온실)
  const has = (k: 'vent' | 'irr' | 'curtain' | 'co2' | 'screen') =>
    rent || (k === 'curtain' ? plan.curtain !== 'none' : k === 'screen' ? plan.curtain === 'peAl2' : plan.equip[k]);
  const heater = rent || plan.heat === 'oil' || plan.heat === 'hp';
  const warm = plan.season === 'spring' || plan.season === 'summer';
  const spring = plan.season === 'spring';
  const light = mode === 'light';
  const glass = shape.glass;
  const cv = glass
    ? light
      ? { panel: 'rgba(225,240,248,0.35)', roofA: 'rgba(225,240,248,0.45)', roofB: 'rgba(240,248,252,0.7)', front: 'rgba(225,240,248,0.4)', frame: 'rgba(60,100,120,0.75)', edge: 'rgba(60,100,120,0.6)', edgeStrong: 'rgba(50,90,110,0.9)' }
      : { panel: 'rgba(200,230,245,0.08)', roofA: 'rgba(200,230,245,0.14)', roofB: 'rgba(200,230,245,0.24)', front: 'rgba(200,230,245,0.12)', frame: 'rgba(220,235,240,0.7)', edge: 'rgba(220,235,240,0.6)', edgeStrong: 'rgba(235,245,250,0.9)' }
    : { panel: P.glassWall, roofA: P.glassRoofA, roofB: P.glassRoofB, front: P.glassFront, frame: P.glassFrame, edge: P.glassWallEdge, edgeStrong: P.glassFrontEdge };
  const sky = warm ? P.skyWarm : P.skyCool;
  const showEq = equipT >= 0;
  const et = Math.max(0, equipT);
  const soilC = light ? '#B79C76' : '#3A3022';
  const curtainX = g.P(0, 0, g.h)[0];
  const ventPath = g.bays.map((bb) => {
    const { a, b, c, d } = bb.vent;
    const q = (p: [number, number, number], up: number) => g.P(p[0], p[1], p[2] + up).map((n) => n.toFixed(1)).join(' ');
    return `M${q(a, 0)} L${q(b, 0)} L${q(c, 0.08)} L${q(d, 0.08)} Z`;
  }).join(' ');
  return (
    <Svg width={width} height={(ART_H * width) / ART_W} viewBox={`0 0 ${ART_W} ${ART_H}`}>
      <Defs>
        <LinearGradient id="ds-sky" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={sky} />
          <Stop offset="1" stopColor={light ? '#FFFFFF' : '#2A3A2C'} stopOpacity={0.9} />
        </LinearGradient>
        <LinearGradient id="ds-roof" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.22} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={ART_W} height={ART_H} fill="url(#ds-sky)" />
      <Circle cx={spring ? 340 : 50} cy={spring ? 34 : 58} r={14} fill={spring ? '#F4EBC0' : '#E89A4A'} opacity={0.85} />
      <Path d={HILL_FAR} fill={light ? '#A9C2B0' : '#1C2C21'} />
      <Path d={HILL_NEAR} fill={light ? '#8DB57E' : '#16251B'} />
      <Path d={g.ground.right} fill={P.groundSide} />
      <Path d={g.ground.front} fill={P.groundFront} />
      <Path d={g.ground.top} fill={P.grass} opacity={light ? 0.9 : 0.55} />
      <Path d={g.ground.apron} fill={light ? '#D8D3C2' : '#2A3229'} opacity={clamp01(t / 0.3)} />
      <Path d={g.ground.path} fill={light ? '#D8D3C2' : '#2A3229'} opacity={clamp01(t / 0.3)} />
      <Path d={g.ground.shadow} fill="#000000" opacity={(light ? 0.1 : 0.22) * clamp01((t - 0.4) / 0.5)} />
      {g.bays.map((bay, i) => {
        const delay = i * 0.16;
        const p = easeOut(clamp01((t - delay) / 0.75));
        const sy = 0.1 + 0.9 * p, ty = 40 * (1 - p);
        const pl = plants[i];
        return (
          <G key={i} opacity={clamp01((t - delay) / 0.3)} transform={`translate(${bay.ox.toFixed(1)} ${(bay.oy + ty).toFixed(1)}) scale(1 ${sy.toFixed(3)}) translate(${(-bay.ox).toFixed(1)} ${(-bay.oy).toFixed(1)})`}>
            <Path d={bay.back} fill={cv.panel} stroke={cv.edge} strokeWidth={0.8} />
            <Path d={bay.floor} fill={shape.hydro ? (light ? '#E4E8E0' : '#26312A') : light ? '#CDBB98' : '#2E2A1F'} />
            <Path d={bay.beds} fill="none" stroke={shape.hydro || g.crop.low ? '#F1F3EE' : soilC} strokeWidth={g.k * (shape.hydro ? 0.07 : 0.1)} strokeLinecap="round" />
            {bay.mulch && !g.crop.low ? <Path d={bay.mulch} fill="none" stroke="#1E211D" strokeWidth={g.k * 0.06} strokeLinecap="round" opacity={0.85} /> : null}
            {heater ? <Path d={bay.pipes} fill="none" stroke={light ? '#A9B3B7' : '#7E8B90'} strokeWidth={1.1} /> : null}
            <Path d={bay.wires} fill="none" stroke={light ? '#8A9590' : '#56625B'} strokeWidth={0.6} />
            <Path d={pl.strings} fill="none" stroke={light ? '#B8C0B9' : '#6B776F'} strokeWidth={0.4} opacity={0.7} />
            <Path d={pl.stems} fill="none" stroke="#3B6E2F" strokeWidth={pl.stemW} strokeLinecap="round" />
            <Path d={pl.leafA} fill={light ? '#4E8E3A' : '#3F7A35'} />
            <Path d={pl.leafB} fill={light ? '#69A84C' : '#56954A'} />
            {pl.flowers ? <Path d={pl.flowers} fill="#F2C94C" /> : null}
            {Object.entries(pl.fruits).map(([c, d]) => (
              <Path key={c} d={d} fill={g.crop.long ? 'none' : c} stroke={g.crop.long ? c : 'rgba(0,0,0,0.18)'} strokeWidth={g.crop.long ? g.k * 0.03 : 0.4} strokeLinecap="round" />
            ))}
            <Path d={bay.roofA} fill={cv.roofA} />
            <Path d={bay.roofB} fill={cv.roofB} />
            <Path d={bay.roofB} fill="url(#ds-roof)" />
            <Path d={bay.frame} fill="none" stroke={cv.frame} strokeWidth={0.7} />
            <Path d={bay.ridge} fill="none" stroke={cv.frame} strokeWidth={1.3} />
            <Path d={bay.sheen} fill="none" stroke="#FFFFFF" strokeWidth={1.4} strokeLinecap="round" opacity={0.35} />
            {bay.wall ? <Path d={bay.wall} fill={cv.panel} stroke={cv.edge} strokeWidth={0.9} /> : null}
            {bay.rollBar ? <Path d={bay.rollBar} stroke={light ? '#7B8A80' : '#9DB0A0'} strokeWidth={1.6} strokeLinecap="round" /> : null}
            <Path d={bay.front} fill={cv.front} stroke={cv.edgeStrong} strokeWidth={1} />
            <Path d={bay.base} fill={light ? '#B9B6AA' : '#4A4F47'} />
            {bay.door ? <Path d={bay.door} fill={light ? 'rgba(28,42,31,0.22)' : 'rgba(14,23,17,0.5)'} /> : null}
            {bay.doorFrame ? <Path d={bay.doorFrame} fill="none" stroke={cv.edgeStrong} strokeWidth={1.1} /> : null}
          </G>
        );
      })}
      {showEq ? (
        <>
          {/* 천창·센서 */}
          {has('vent') ? <Drop t={et} delay={0}><Path d={ventPath} fill="rgba(242,201,76,0.35)" stroke="#F2C94C" strokeWidth={1.1} /></Drop> : null}
          <Drop t={et} delay={0.15}>
            <Path d={g.sensor.wire} stroke={light ? '#7F8A84' : '#8FA88A'} strokeWidth={0.6} />
            <Path d={g.sensor.box.top} fill="#F2F4F0" />
            <Path d={g.sensor.box.front} fill="#C9D2CC" />
            <Path d={g.sensor.box.side} fill="#A9B5AE" />
            <Circle cx={g.sensor.ring[0]} cy={g.sensor.ring[1]} r={7 * (0.4 + 1.4 * ((et % 1.8) / 1.8))} fill="none" stroke={P.accent} strokeWidth={1.4} opacity={0.9 * (1 - (et % 1.8) / 1.8)} />
          </Drop>
          {/* 보온커튼·점적 관수·난방기 */}
          {has('curtain') ? (
            <Unfold t={et} delay={0.1} x0={curtainX}>
              <Path d={g.curtain} fill="rgba(236,220,180,0.3)" stroke="rgba(236,220,180,0.8)" strokeWidth={0.8} />
            </Unfold>
          ) : null}
          {has('irr') ? (
            <Drop t={et} delay={0.3}>
              <Path d={g.bays.map((bb) => bb.drip).join(' ')} fill="none" stroke="#6EC1F0" strokeWidth={1.3} strokeDasharray="4 4" strokeDashoffset={-((et / 0.8) * 16) % 16} />
            </Drop>
          ) : null}
          {heater ? (
            <Drop t={et} delay={0.45}>
              <Path d={g.heater.top} fill="#E3E9EC" />
              <Path d={g.heater.front} fill="#B4C0C6" />
              <Path d={g.heater.side} fill="#8795A0" />
              <Circle cx={g.heater.fan[0]} cy={g.heater.fan[1]} r={g.k * 0.075} fill="#5E6B73" />
              <Circle
                cx={g.heater.fan[0]}
                cy={g.heater.fan[1]}
                r={g.k * 0.06}
                fill="none"
                stroke="#C9D2D6"
                strokeWidth={1.4}
                strokeDasharray="3 2"
                transform={`rotate(${((et * 360) % 360).toFixed(0)} ${g.heater.fan[0].toFixed(1)} ${g.heater.fan[1].toFixed(1)})`}
              />
              <Circle cx={g.heater.fan[0]} cy={g.heater.fan[1]} r={g.k * 0.24} fill="#E8A33A" opacity={0.22 * (0.55 + 0.45 * (0.5 + 0.5 * Math.sin((et / 1.6) * Math.PI * 2)))} />
            </Drop>
          ) : null}
          {/* 수경: 양액기 */}
          {shape.hydro && has('irr') ? (
            <Drop t={et} delay={0.2}>
              <Path d={g.nutri.top} fill="#8DB6D6" />
              <Path d={g.nutri.front} fill="#4B7FA6" />
              <Path d={g.nutri.side} fill="#355E7D" />
            </Drop>
          ) : null}
          {/* CO2 발생기·알루미늄 스크린 */}
          {has('co2') ? (
            <Drop t={et} delay={0}>
              <Path d={g.co2.top} fill="#D3DCD6" />
              <Path d={g.co2.front} fill="#9AA7A0" />
              <Path d={g.co2.side} fill="#6E7A74" />
            </Drop>
          ) : null}
          {has('screen') ? (
            <Unfold t={et} delay={0.3} x0={curtainX}>
              <Path d={g.shadeNet} fill={light ? 'rgba(40,60,45,0.25)' : 'rgba(10,18,12,0.5)'} stroke={light ? 'rgba(47,122,52,0.7)' : 'rgba(159,210,126,0.6)'} strokeWidth={1} strokeDasharray="3 3" />
            </Unfold>
          ) : null}
        </>
      ) : null}
    </Svg>
  );
}
