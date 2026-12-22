/**
 * 움직이는 스마트팜 온실 그림 (담당: 최준원). 화면 시안 2·3번의 등각 투영 온실을 옮김.
 * 시각(hour)에 따라 하늘·해·달·별이 바뀌고, 제어 상태에 따라 천창·커튼·차광·난방·관수가 움직임.
 * 작물은 화방 상태(꽃눈·꽃·초록 열매·익는 중)와 생육 진행(prog)으로 그림.
 * 12-22: 설계대로 동 수·피복·재배 방식을 그리고, 줄기·잎·유인 줄·난방 레일·배지까지 실제 온실처럼 (house-geo.ts).
 */
import { memo, useMemo } from 'react';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import type { TrussView } from '@/sim/season';

import { circ, houseGeo, plantPaths, VB_H, VB_W, type HouseShape, type TrussDot } from './house-geo';
import { P, useThemeMode } from './ui';

export type ArtState = {
  hour: number;
  heatOn: boolean;
  /** 난방기가 있는 온실 (없으면 난방기 상자를 안 그림, 기본 있음) */
  heater?: boolean;
  /** 천창 열림 0~1 */
  vent: number;
  watering: boolean;
  curtain: boolean;
  /** 보온커튼이 있는 온실 (없으면 걷힌 커튼도 안 그림) */
  hasCurtain?: boolean;
  /** 차광 스크린 닫힘 */
  shade?: boolean;
  /** 0~1 작물 키 */
  prog: number;
  trusses: TrussView[];
  /** 병해충 발생 (잎에 벌레 점) */
  bugs?: boolean;
  humid?: boolean;
};

const SKY_DARK: [number, string][] = [[0, '#0A120D'], [5, '#0A120D'], [6, '#3B2A1F'], [7.5, '#1D3426'], [16.5, '#1D3426'], [18, '#3B2A1F'], [19.5, '#0A120D'], [24, '#0A120D']];
/** 밝은 판: 낮 하늘은 밝게, 밤은 남색 */
const SKY_LIGHT: [number, string][] = [[0, '#1E2A33'], [5, '#1E2A33'], [6, '#E9C9A8'], [7.5, '#BFDDEE'], [16.5, '#BFDDEE'], [18, '#E9C9A8'], [19.5, '#1E2A33'], [24, '#1E2A33']];
function mix(c1: string, c2: string, t: number) {
  return '#' + [0, 2, 4].map((i) => Math.round(parseInt(c1.substr(1 + i, 2), 16) * (1 - t) + parseInt(c2.substr(1 + i, 2), 16) * t).toString(16).padStart(2, '0')).join('');
}
export function skyAt(hr: number, light = false) {
  const SKY = light ? SKY_LIGHT : SKY_DARK;
  for (let i = 0; i < SKY.length - 1; i++) if (hr >= SKY[i][0] && hr < SKY[i + 1][0]) return mix(SKY[i][1], SKY[i + 1][1], (hr - SKY[i][0]) / (SKY[i + 1][0] - SKY[i][0]));
  return SKY[0][1];
}

/** 화방 상태 → 그림 (꽃눈 연두 · 꽃 노랑 · 초록 열매 · 익는 중 빨강) */
const TRUSS_DOT: Record<TrussView['state'], TrussDot | null> = {
  '아직': null,
  '꽃눈': { color: '#C9DDA0', r: 0.008, flower: true },
  '꽃 · 착과': { color: '#F2C94C', r: 0.011, flower: true },
  '초록 열매': { color: '#7DB44E', r: 0.02 },
  '익는 중': { color: '#E0573A', r: 0.024 },
  '수확': null,
};

const DEFAULT_SHAPE: HouseShape = { bays: 3, single: false, glass: false, hydro: false, big: false };

/** 먼 산 실루엣 (두 겹) */
const HILL_FAR = 'M0 108 C40 92 70 96 110 86 C150 76 180 92 220 84 C262 76 300 90 340 80 C360 76 380 82 390 80 L390 150 L0 150 Z';
const HILL_NEAR = 'M0 124 C50 112 90 120 140 108 C190 98 230 116 280 106 C320 98 360 112 390 104 L390 160 L0 160 Z';

function GreenhouseArtBase({ state, width, shape = DEFAULT_SHAPE }: { state: ArtState; width: number; shape?: HouseShape }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  const light = useThemeMode() === 'light';
  const g = useMemo(() => houseGeo(shape), [shape.bays, shape.single, shape.glass, shape.hydro, shape.big]); // eslint-disable-line react-hooks/exhaustive-deps
  const trussKey = state.trusses.map((t) => t.state).join('|');
  const dots = useMemo(() => state.trusses.map((t) => TRUSS_DOT[t.state]).filter((d): d is TrussDot => !!d).slice(0, 5), [trussKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const progQ = Math.round(state.prog * 40) / 40;
  const plants = useMemo(() => plantPaths(g, progQ, dots, { bugs: state.bugs }), [g, progQ, dots, state.bugs]);
  const { hour: hr } = state;
  const night = hr < 6 || hr >= 18;
  const sky = skyAt(hr, light);
  const horizon = mix(sky, light ? '#FFFFFF' : '#5A6B50', night ? 0.08 : 0.35);
  const arc = (t: number): [number, number] => [24 + t * (VB_W - 48), VB_H * 0.36 - Math.sin(Math.PI * t) * VB_H * 0.27];
  const ts = (hr - 6) / 12, tm = ((hr - 18 + 24) % 24) / 12;
  const sunUp = ts > 0 && ts < 1, moonUp = tm > 0 && tm < 1;
  const sp = arc(Math.min(1, Math.max(0, ts))), mp = arc(Math.min(1, Math.max(0, tm)));
  const sunFade = sunUp ? Math.min(1, Math.sin(Math.PI * ts) * 4) : 0;
  const moonFade = moonUp ? Math.min(1, Math.sin(Math.PI * tm) * 4) : 0;
  const dark = night ? 0.45 : sunUp ? Math.max(0, 0.3 - Math.sin(Math.PI * ts) * 0.6) : 0.3;

  // 천창: 열림만큼 날개가 들림
  let vents = '';
  let air = '';
  const lift = state.vent * 0.14;
  g.bays.forEach((bb) => {
    const { a, b, c, d } = bb.vent;
    const q = (p: [number, number, number], up: number) => g.P(p[0], p[1], p[2] + up);
    vents += `M${q(a, 0).map((n) => n.toFixed(1)).join(' ')} L${q(b, 0).map((n) => n.toFixed(1)).join(' ')} L${q(c, lift).map((n) => n.toFixed(1)).join(' ')} L${q(d, lift).map((n) => n.toFixed(1)).join(' ')} Z `;
    if (state.vent > 0) [0.4, 0.6].forEach((tt) => {
      const s0 = g.P(c[0] - 0.05, g.L * tt, c[2] + lift), s1 = g.P(c[0] + 0.05, g.L * tt, c[2] + lift + 0.45);
      air += `M${s0[0].toFixed(1)} ${s0[1].toFixed(1)} Q${(s0[0] + 10).toFixed(1)} ${((s0[1] + s1[1]) / 2).toFixed(1)} ${s1[0].toFixed(1)} ${s1[1].toFixed(1)} `;
    });
  });
  // 난방 레일의 더운 공기
  let warm = '';
  if (state.heatOn) g.bays.forEach((bb) => bb.rows.forEach((r, ri) => {
    if (ri % 2) return;
    const s0 = g.P(r.rx + 0.11, g.L * 0.7, 0.05), s1 = g.P(r.rx + 0.11, g.L * 0.3, 0.22);
    warm += `M${s0[0].toFixed(1)} ${s0[1].toFixed(1)} Q${(s0[0] - 6).toFixed(1)} ${((s0[1] + s1[1]) / 2).toFixed(1)} ${s1[0].toFixed(1)} ${s1[1].toFixed(1)} `;
  }));
  const ringP = (hr * 0.55) % 1;
  // 물방울: 점적 줄에서 떨어짐
  let drops = '';
  if (state.watering) {
    const ph = (hr * 30) % 1;
    g.bays.forEach((bb) => bb.rows.forEach((r, ri) => r.ys.forEach((y, i) => {
      if ((i + ri) % 2) return;
      drops += circ(g.P(r.rx + 0.03, y, g.z0 + 0.05 * (1 - ((ph + i * 0.17) % 1))), 1.1) + ' ';
    })));
  }
  const stars = [[40, 30], [90, 18], [150, 40], [210, 22], [270, 34], [330, 14], [365, 44], [120, 52]];
  const glassLook = shape.glass
    ? light
      ? { roofA: 'rgba(225,240,248,0.45)', roofB: 'rgba(240,248,252,0.7)', front: 'rgba(225,240,248,0.4)', frame: 'rgba(60,100,120,0.75)' }
      : { roofA: 'rgba(200,230,245,0.14)', roofB: 'rgba(200,230,245,0.24)', front: 'rgba(200,230,245,0.12)', frame: 'rgba(220,235,240,0.7)' }
    : { roofA: P.glassRoofA, roofB: P.glassRoofB, front: P.glassFront, frame: P.glassFrame };
  const soilC = light ? '#B79C76' : '#3A3022';

  return (
    <Svg width={width} height={(width * VB_H) / VB_W} viewBox={`0 0 ${VB_W} ${VB_H}`}>
      <Defs>
        <LinearGradient id="gh-sky" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={sky} />
          <Stop offset="1" stopColor={horizon} />
        </LinearGradient>
        <LinearGradient id="gh-roof" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={night ? 0.04 : 0.22} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={VB_W} height={VB_H} fill="url(#gh-sky)" />
      {night ? stars.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={1.1} fill="#DDE6F0" opacity={0.5 + 0.4 * Math.abs(Math.sin(hr * 3 + i))} />) : null}
      <Circle cx={sp[0]} cy={sp[1]} r={24} fill="#F4EBC0" opacity={0.16 * sunFade} />
      <Circle cx={sp[0]} cy={sp[1]} r={11} fill={Math.sin(Math.PI * Math.max(0, ts)) < 0.35 ? '#F2A65A' : '#F7EFC6'} opacity={0.95 * sunFade} />
      <Circle cx={mp[0]} cy={mp[1]} r={10} fill="#DDE6F0" opacity={0.9 * moonFade} />
      <Circle cx={mp[0] + 5} cy={mp[1] - 4} r={8.5} fill={sky} opacity={0.9 * moonFade} />
      <Path d={HILL_FAR} fill={mix(horizon, light ? '#7FA08A' : '#1A2A1F', 0.45)} />
      <Path d={HILL_NEAR} fill={mix(horizon, light ? '#6E9A63' : '#14231A', 0.7)} />

      {/* 땅: 풀밭 · 자갈 둘레 · 문 앞 길 · 그림자 */}
      <Path d={g.ground.right} fill={P.groundSide} />
      <Path d={g.ground.front} fill={P.groundFront} />
      <Path d={g.ground.top} fill={P.grass} opacity={light ? 0.9 : 0.55} />
      <Path d={g.ground.apron} fill={light ? '#D8D3C2' : '#2A3229'} />
      <Path d={g.ground.path} fill={light ? '#D8D3C2' : '#2A3229'} />
      <Path d={g.ground.shadow} fill="#000000" opacity={light ? 0.1 : 0.22} />

      {/* 안쪽: 뒷벽 · 바닥 · 두둑/배지 · 난방 레일 · 점적 줄 */}
      {g.bays.map((bb, i) => <Path key={`b${i}`} d={bb.back} fill={P.glassBack} stroke={P.glassBackEdge} strokeWidth={0.8} />)}
      {g.bays.map((bb, i) => <Path key={`f${i}`} d={bb.floor} fill={shape.hydro ? (light ? '#E4E8E0' : '#26312A') : light ? '#CDBB98' : '#2E2A1F'} />)}
      {g.bays.map((bb, i) => (
        <G key={`r${i}`}>
          <Path d={bb.beds} fill="none" stroke={shape.hydro ? '#F1F3EE' : soilC} strokeWidth={g.k * (shape.hydro ? 0.07 : 0.1)} strokeLinecap="round" />
          {bb.mulch ? <Path d={bb.mulch} fill="none" stroke="#1E211D" strokeWidth={g.k * 0.06} strokeLinecap="round" opacity={0.85} /> : null}
          {state.heater !== false ? <Path d={bb.pipes} fill="none" stroke={light ? '#A9B3B7' : '#7E8B90'} strokeWidth={1.1} /> : null}
          <Path d={bb.drip} fill="none" stroke="#3E86B0" strokeWidth={0.9} opacity={state.watering ? 1 : 0.5} />
        </G>
      ))}
      {state.heatOn ? <Path d={warm} stroke="#E8A33A" strokeWidth={1.6} fill="none" opacity={0.75} strokeDasharray="5 5" strokeDashoffset={-(hr * 200) % 20} /> : null}

      {/* 작물: 유인 줄 · 줄기 · 잎 · 꽃 · 열매 */}
      {g.bays.map((bb, i) => <Path key={`w${i}`} d={bb.wires} fill="none" stroke={light ? '#8A9590' : '#56625B'} strokeWidth={0.6} />)}
      <Path d={plants.strings} fill="none" stroke={light ? '#B8C0B9' : '#6B776F'} strokeWidth={0.4} opacity={0.7} />
      <Path d={plants.stems} fill="none" stroke="#3B6E2F" strokeWidth={plants.stemW} strokeLinecap="round" />
      <Path d={plants.leafA} fill={light ? '#4E8E3A' : '#3F7A35'} />
      <Path d={plants.leafB} fill={light ? '#69A84C' : '#56954A'} />
      {plants.flowers ? <Path d={plants.flowers} fill="#F2C94C" /> : null}
      {Object.entries(plants.fruits).map(([c, d]) => <Path key={c} d={d} fill={c} stroke="rgba(0,0,0,0.18)" strokeWidth={0.4} />)}
      {plants.bugs ? <Path d={plants.bugs} fill="#F4F4E8" stroke="#6B7A3A" strokeWidth={0.5} /> : null}
      {drops ? <Path d={drops} fill="#6EC1F0" /> : null}

      {/* 센서 상자 (가운데 동, 작물 높이에 매닮) */}
      <Path d={g.sensor.wire} stroke={light ? '#7F8A84' : '#8FA88A'} strokeWidth={0.6} />
      <Path d={g.sensor.box.top} fill="#F2F4F0" />
      <Path d={g.sensor.box.front} fill="#C9D2CC" />
      <Path d={g.sensor.box.side} fill="#A9B5AE" />
      <Circle cx={g.sensor.ring[0]} cy={g.sensor.ring[1]} r={7 * (0.4 + 1.4 * ringP)} fill="none" stroke={P.accent} strokeWidth={1.3} opacity={0.9 * (1 - ringP)} />

      {state.humid && night ? [[0.25, 0.4], [0.55, 0.65], [0.8, 0.3]].map((q, i) => { const p = g.P(g.X * q[0], g.L * q[1], 0.28); return <Ellipse key={i} cx={p[0]} cy={p[1]} rx={g.k * 0.5} ry={g.k * 0.16} fill="#DDE6F0" opacity={0.1 + 0.05 * Math.sin(hr * 2 + i)} />; }) : null}

      {/* 보온커튼: 닫히면 처마 높이에 막, 열리면 처마 쪽으로 걷힌 띠 · 차광 스크린 */}
      {state.hasCurtain !== false ? (
        state.curtain
          ? <Path d={g.curtain} fill="rgba(236,220,180,0.42)" stroke="rgba(236,220,180,0.9)" strokeWidth={0.8} />
          : <Path d={g.curtainOpen} fill="none" stroke="rgba(236,220,180,0.75)" strokeWidth={2.2} strokeLinecap="round" />
      ) : null}
      {state.shade ? <Path d={g.shadeNet} fill={light ? 'rgba(40,60,45,0.28)' : 'rgba(10,18,12,0.5)'} stroke={light ? 'rgba(47,122,52,0.6)' : 'rgba(159,210,126,0.5)'} strokeWidth={0.8} strokeDasharray="3 3" /> : null}

      {/* 지붕·뼈대 */}
      {g.bays.map((bb, i) => (
        <G key={`roof${i}`}>
          <Path d={bb.roofA} fill={glassLook.roofA} />
          <Path d={bb.roofB} fill={glassLook.roofB} />
          <Path d={bb.roofB} fill="url(#gh-roof)" />
          <Path d={bb.frame} fill="none" stroke={glassLook.frame} strokeWidth={0.7} />
          <Path d={bb.ridge} fill="none" stroke={glassLook.frame} strokeWidth={1.3} />
          <Path d={bb.sheen} fill="none" stroke="#FFFFFF" strokeWidth={1.4} strokeLinecap="round" opacity={night ? 0.08 : 0.35} />
        </G>
      ))}
      <Path d={vents} fill={state.vent > 0 ? 'rgba(242,201,76,0.38)' : glassLook.roofA} stroke={state.vent > 0 ? '#F2C94C' : glassLook.frame} strokeWidth={1} />
      {air ? <Path d={air} fill="none" stroke="#DDEFF5" strokeWidth={1.5} strokeLinecap="round" strokeDasharray="5 7" strokeDashoffset={-(hr * 40) % 24} opacity={0.8} /> : null}

      {/* 바깥 벽 · 기초 · 출입문 */}
      {g.bays.map((bb, i) => (
        <G key={`wall${i}`}>
          {bb.wall ? <Path d={bb.wall} fill={P.glassWall} stroke={P.glassWallEdge} strokeWidth={0.9} /> : null}
          {bb.rollBar ? <Path d={bb.rollBar} stroke={light ? '#7B8A80' : '#9DB0A0'} strokeWidth={1.6} strokeLinecap="round" /> : null}
          <Path d={bb.front} fill={glassLook.front} stroke={P.glassFrontEdge} strokeWidth={1} />
          <Path d={bb.base} fill={light ? '#B9B6AA' : '#4A4F47'} />
          {bb.door ? <Path d={bb.door} fill={light ? 'rgba(28,42,31,0.22)' : 'rgba(14,23,17,0.5)'} /> : null}
          {bb.doorFrame ? <Path d={bb.doorFrame} fill="none" stroke={P.glassFrontEdge} strokeWidth={1.1} /> : null}
        </G>
      ))}

      {/* 바깥 난방기 (히트펌프 실외기·온풍기) */}
      <G opacity={state.heater === false ? 0 : 1}>
        <Path d={g.heater.top} fill="#E3E9EC" />
        <Path d={g.heater.front} fill="#B4C0C6" />
        <Path d={g.heater.side} fill="#8795A0" />
        <Circle cx={g.heater.fan[0]} cy={g.heater.fan[1]} r={g.k * 0.075} fill="#5E6B73" />
        <Circle cx={g.heater.fan[0]} cy={g.heater.fan[1]} r={g.k * 0.06} fill="none" stroke="#C9D2D6" strokeWidth={1.4} strokeDasharray="3 2" transform={`rotate(${((hr * (state.heatOn ? 2400 : 300)) % 360).toFixed(0)} ${g.heater.fan[0].toFixed(1)} ${g.heater.fan[1].toFixed(1)})`} />
        <Circle cx={g.heater.fan[0]} cy={g.heater.fan[1]} r={g.k * 0.26} fill="#E8A33A" opacity={state.heatOn ? 0.28 : 0} />
      </G>
      {dark > 0 ? <Rect x={0} y={0} width={VB_W} height={VB_H} fill="#05080A" opacity={light ? dark * 0.35 : dark * 0.25} /> : null}
    </Svg>
  );
}

export const GreenhouseArt = memo(GreenhouseArtBase);
