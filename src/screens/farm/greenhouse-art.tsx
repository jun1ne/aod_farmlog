/**
 * 움직이는 스마트팜 온실 그림 (담당: 최준원). 화면 시안 2·3번의 등각 투영 온실을 옮김.
 * 시각(hour)에 따라 하늘·해·달·별이 바뀌고, 제어 상태에 따라 천창·커튼·차광·난방·관수가 움직임.
 * 작물은 화방 상태(꽃눈·꽃·초록 열매·익는 중)와 생육 진행(prog)으로 그림.
 * 12-22: 설계대로 동 수·피복·재배 방식을 그리고, 줄기·잎·유인 줄·난방 레일·배지까지 실제 온실처럼 (house-geo.ts).
 */
import { memo, useMemo } from 'react';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

import type { TrussView } from '@/sim/season';

import { CAM0, camKey, circ, frameBox, houseGeo, plantPaths, VB_H, VB_W, type Cam, type HouseShape, type TrussDot } from './house-geo';
import { FieldExtras, SkyExtras } from './scenery';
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
  /** 유동팬이 있는 온실 (설계 장비 fan) */
  fan?: boolean;
  /** CO2 공급기가 있는 온실 (설계 장비 co2) — 낮에 켬 */
  co2?: boolean;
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

/** 팬 날개 3장 (a = 돈 각도, 도) */
export function blades(c: [number, number], r: number, a: number) {
  let d = '';
  for (let i = 0; i < 3; i++) {
    const t = ((a + i * 120) * Math.PI) / 180, w = 0.45;
    const p1 = [c[0] + Math.cos(t - w) * r, c[1] + Math.sin(t - w) * r * 0.9];
    const p2 = [c[0] + Math.cos(t + w) * r, c[1] + Math.sin(t + w) * r * 0.9];
    d += `M${c[0].toFixed(1)} ${c[1].toFixed(1)} L${p1[0].toFixed(1)} ${p1[1].toFixed(1)} Q${(c[0] + Math.cos(t) * r * 1.15).toFixed(1)} ${(c[1] + Math.sin(t) * r * 1.05).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)} Z `;
  }
  return d;
}

const DEFAULT_SHAPE: HouseShape = { bays: 3, single: false, glass: false, hydro: false, big: false };

/** 먼 산 실루엣 (두 겹) */
const HILL_FAR = 'M0 108 C40 92 70 96 110 86 C150 76 180 92 220 84 C262 76 300 90 340 80 C360 76 380 82 390 80 L390 150 L0 150 Z';
const HILL_NEAR = 'M0 124 C50 112 90 120 140 108 C190 98 230 116 280 106 C320 98 360 112 390 104 L390 160 L0 160 Z';

/**
 * @param vb 확대한 보기 (ZoomArt). 없으면 전체
 * @param zoom 확대 배율 — 1.5배부터 지붕·앞벽이 걷히고, 1.8배부터 잎·열매를 자세히 그림
 */
function GreenhouseArtBase({ state, width, height, shape = DEFAULT_SHAPE, vb, zoom = 1, cam = CAM0 }: { state: ArtState; width: number; height?: number; shape?: HouseShape; vb?: string; zoom?: number; cam?: Cam }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  const light = useThemeMode() === 'light';
  const ck = camKey(cam);
  const box = frameBox(width, height);
  const g = useMemo(() => houseGeo(shape, 'tomato', ck.cam, box), [shape.bays, shape.single, shape.glass, shape.hydro, shape.big, ck.key, box.vh]); // eslint-disable-line react-hooks/exhaustive-deps
  const trussKey = state.trusses.map((t) => t.state).join('|');
  const dots = useMemo(() => state.trusses.map((t) => TRUSS_DOT[t.state]).filter((d): d is TrussDot => !!d).slice(0, 5), [trussKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const progQ = Math.round(state.prog * 40) / 40;
  const detail = zoom >= 1.8;
  const plants = useMemo(() => plantPaths(g, progQ, dots, { bugs: state.bugs, detail }), [g, progQ, dots, state.bugs, detail]);
  // 지붕·앞벽 걷기 (0 그대로 ~ 1 거의 투명)
  const peel = Math.max(0, Math.min(1, (zoom - 1.5) / 1.2));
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
      drops += circ(g.P(r.rx + 0.03, y, g.z0 + 0.06 * (1 - ((ph + i * 0.17) % 1))), Math.max(0.6, g.k * 0.016)) + ' ';
    })));
  }
  const stars = [[40, 30], [90, 18], [150, 40], [210, 22], [270, 34], [330, 14], [365, 44], [120, 52]];
  const glassLook = shape.glass
    ? light
      ? { roofA: 'rgba(225,240,248,0.45)', roofB: 'rgba(240,248,252,0.7)', front: 'rgba(225,240,248,0.4)', frame: 'rgba(60,100,120,0.75)' }
      : { roofA: 'rgba(200,230,245,0.14)', roofB: 'rgba(200,230,245,0.24)', front: 'rgba(200,230,245,0.12)', frame: 'rgba(220,235,240,0.7)' }
    : { roofA: P.glassRoofA, roofB: P.glassRoofB, front: P.glassFront, frame: P.glassFrame };
  const soilC = light ? '#B79C76' : '#3A3022';
  const co2On = !!state.co2 && !night && state.vent < 0.3;
  const fanR = g.k * 0.07;
  // 이름표 글자: 화면에서 늘 같은 크기 (확대 배율로 나눔)
  const fs = 7 / zoom;
  const tags: { p: [number, number]; text: string; c: string }[] = [];
  if (state.heater !== false && state.heatOn) tags.push({ p: g.heater.tag, text: '난방 가동', c: '#E8A33A' });
  if (state.vent > 0) tags.push({ p: g.P(g.bays[g.bays.length - 1].x0 + 0.5, g.L * 0.5, g.h + g.R + 0.12), text: '천창 열림', c: '#F2C94C' });
  if (state.watering) tags.push({ p: g.P(g.bays[0].x0 + 0.3, g.L * 0.85, 0.25), text: shape.hydro ? '양액 공급' : '점적 관수', c: '#6EC1F0' });
  if (state.fan !== false && zoom > 1.25) tags.push({ p: g.fans[0], text: '유동팬', c: '#9DB0BA' });
  if (co2On) tags.push({ p: g.co2.tag, text: 'CO2 공급', c: '#9FD27E' });
  if (state.hasCurtain !== false && state.curtain) tags.push({ p: g.P(g.X * 0.3, g.L * 0.2, g.h + 0.05), text: '보온커튼 닫힘', c: '#ECDCB4' });
  if (state.shade) tags.push({ p: g.P(g.X * 0.7, g.L * 0.2, g.h + g.R + 0.1), text: '차광 닫힘', c: '#9FD27E' });

  const heaterEl = (
      <G opacity={state.heater === false ? 0 : 1}>
      <Path d={g.heater.pipe} stroke={state.heatOn ? '#E8A33A' : light ? '#8D989E' : '#6F7C83'} strokeWidth={g.k * 0.05} strokeLinecap="round" />
      <Path d={g.heater.top} fill="#E3E9EC" stroke="#9AA6AD" strokeWidth={0.4} />
      <Path d={g.heater.front} fill="#B4C0C6" stroke="#8795A0" strokeWidth={0.4} />
      <Path d={g.heater.side} fill="#8795A0" stroke="#6E7C86" strokeWidth={0.4} />
      <Circle cx={g.heater.fan[0]} cy={g.heater.fan[1]} r={g.k * 0.1} fill="#3E4A52" stroke="#C9D2D6" strokeWidth={0.5} />
      <Path d={blades(g.heater.fan, g.k * 0.085, hr * (state.heatOn ? 5200 : 0) + 20)} fill="#C9D2D6" />
      <Circle cx={g.heater.fan[0]} cy={g.heater.fan[1]} r={g.k * 0.018} fill="#E3E9EC" />
      {state.heatOn ? <Circle cx={g.heater.fan[0]} cy={g.heater.fan[1]} r={g.k * (0.22 + 0.04 * Math.sin(hr * 40))} fill="#E8A33A" opacity={0.25} /> : null}
      {state.heatOn ? <Circle cx={g.heater.lamp[0]} cy={g.heater.lamp[1]} r={Math.max(0.8, g.k * 0.014)} fill="#7BE07B" /> : null}
    </G>
  );
  const nutriEl = shape.hydro ? (
        <G>
          <Path d={g.nutri.top} fill="#8DB6D6" stroke="#5F87A6" strokeWidth={0.4} />
          <Path d={g.nutri.front} fill="#5F87A6" />
          <Path d={g.nutri.side} fill="#4A6E8A" />
          {state.watering ? <Circle cx={g.nutri.lamp[0]} cy={g.nutri.lamp[1]} r={Math.max(0.8, g.k * 0.016)} fill="#6EC1F0" opacity={0.6 + 0.4 * Math.sin(hr * 60)} /> : null}
        </G>
      ) : null;
  const doorEl = g.bays.map((bb, i) => (bb.door ? (
    <G key={`door${i}`}>
      <Path d={bb.door} fill={light ? 'rgba(28,42,31,0.22)' : 'rgba(14,23,17,0.5)'} />
      <Path d={bb.doorFrame} fill="none" stroke={P.glassFrontEdge} strokeWidth={1.1} />
    </G>
  ) : null));

  return (
    <Svg width={width} height={height ?? (width * VB_H) / VB_W} viewBox={vb ?? `0 0 ${VB_W} ${VB_H}`}>
      <Defs>
        <LinearGradient id="gh-sky" x1="0" y1={box.y0} x2="0" y2={VB_H} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={sky} />
          <Stop offset="1" stopColor={horizon} />
        </LinearGradient>
        <LinearGradient id="gh-roof" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={night ? 0.04 : 0.22} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Rect x={-20} y={box.y0 - 2} width={VB_W + 40} height={VB_H - box.y0 + 2} fill="url(#gh-sky)" />
      <SkyExtras sky={sky} t={hr} night={night} light={light} />
      {night ? stars.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={1.1} fill="#DDE6F0" opacity={0.5 + 0.4 * Math.abs(Math.sin(hr * 3 + i))} />) : null}
      <Circle cx={sp[0]} cy={sp[1]} r={24} fill="#F4EBC0" opacity={0.16 * sunFade} />
      <Circle cx={sp[0]} cy={sp[1]} r={11} fill={Math.sin(Math.PI * Math.max(0, ts)) < 0.35 ? '#F2A65A' : '#F7EFC6'} opacity={0.95 * sunFade} />
      <Circle cx={mp[0]} cy={mp[1]} r={10} fill="#DDE6F0" opacity={0.9 * moonFade} />
      <Circle cx={mp[0] + 5} cy={mp[1] - 4} r={8.5} fill={sky} opacity={0.9 * moonFade} />
      <Path d={HILL_FAR} fill={mix(horizon, light ? '#7FA08A' : '#1A2A1F', 0.45)} />
      <Path d={HILL_NEAR} fill={mix(horizon, light ? '#6E9A63' : '#14231A', 0.7)} />
      {/* 먼 들판 (산 아래부터 그림 끝까지) */}
      <Rect x={0} y={150} width={VB_W} height={VB_H - 150} fill={light ? '#B9D3A2' : '#132019'} />
      <FieldExtras t={hr} light={light} night={night} />

      {/* 땅: 풀밭 · 자갈 둘레 · 문 앞 길 · 그림자 */}
      <Path d={g.ground.right} fill={P.groundSide} />
      <Path d={g.ground.front} fill={P.groundFront} />
      <Path d={g.ground.top} fill={P.grass} opacity={light ? 0.9 : 0.55} />
      <Path d={g.ground.apron} fill={light ? '#D8D3C2' : '#2A3229'} />
      <Path d={g.ground.path} fill={light ? '#D8D3C2' : '#2A3229'} />
      <Path d={g.ground.shadow} fill="#000000" opacity={light ? 0.1 : 0.22} />

      {/* 안쪽: 뒷벽 · 바닥 · 두둑/배지 · 난방 레일 · 점적 줄 */}
      {!g.heaterNear ? heaterEl : null}
      {!g.nutriNear ? nutriEl : null}
      {g.bays.map((bb, i) => <Path key={`b${i}`} d={bb.back} fill={P.glassBack} stroke={P.glassBackEdge} strokeWidth={0.8} />)}
      {!g.doorNear ? doorEl : null}
      {g.bays.map((bb, i) => <Path key={`f${i}`} d={bb.floor} fill={shape.hydro ? (light ? '#E4E8E0' : '#26312A') : light ? '#CDBB98' : '#2E2A1F'} />)}
      {g.bays.map((bb, i) => (
        <G key={`r${i}`}>
          <Path d={bb.beds} fill="none" stroke={shape.hydro ? '#F1F3EE' : soilC} strokeWidth={g.k * (shape.hydro ? 0.07 : 0.1)} strokeLinecap="round" />
          {bb.mulch ? <Path d={bb.mulch} fill="none" stroke="#1E211D" strokeWidth={g.k * 0.06} strokeLinecap="round" opacity={0.85} /> : null}
          {state.heater !== false ? <Path d={bb.pipes} fill="none" stroke={state.heatOn ? '#E8963A' : light ? '#A9B3B7' : '#7E8B90'} strokeWidth={state.heatOn ? 1.5 : 1.1} opacity={state.heatOn ? 0.75 + 0.25 * Math.sin(hr * 20) : 1} /> : null}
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
      {plants.veins ? <Path d={plants.veins} fill="none" stroke={light ? '#2F5E26' : '#2A5222'} strokeWidth={0.25} /> : null}
      {plants.flowers ? <Path d={plants.flowers} fill="#F2C94C" /> : null}
      {Object.entries(plants.fruits).map(([c, d]) => <Path key={c} d={d} fill={c} stroke="rgba(0,0,0,0.18)" strokeWidth={0.4} />)}
      {plants.calyx ? <Path d={plants.calyx} fill="#3F7A2E" /> : null}
      {plants.shine ? <Path d={plants.shine} fill="#FFFFFF" opacity={0.55} /> : null}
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
          ? <Path d={g.curtain} fill="rgba(236,220,180,0.42)" stroke="rgba(236,220,180,0.9)" strokeWidth={0.8} opacity={1 - peel * 0.7} />
          : <Path d={g.curtainOpen} fill="none" stroke="rgba(236,220,180,0.75)" strokeWidth={zoom > 1.5 ? 1.2 : 2.2} strokeLinecap="round" opacity={1 - peel * 0.75} />
      ) : null}
      {state.shade ? <Path opacity={1 - peel * 0.6} d={g.shadeNet} fill={light ? 'rgba(40,60,45,0.28)' : 'rgba(10,18,12,0.5)'} stroke={light ? 'rgba(47,122,52,0.6)' : 'rgba(159,210,126,0.5)'} strokeWidth={0.8} strokeDasharray="3 3" /> : null}

      {/* 지붕·뼈대 */}
      {g.bays.map((bb, i) => (
        <G key={`roof${i}`} opacity={1 - peel * 0.85}>
          <Path d={bb.roofA} fill={glassLook.roofA} />
          <Path d={bb.roofB} fill={glassLook.roofB} />
          <Path d={bb.roofB} fill="url(#gh-roof)" />
          <Path d={bb.frame} fill="none" stroke={glassLook.frame} strokeWidth={0.7} />
          <Path d={bb.ridge} fill="none" stroke={glassLook.frame} strokeWidth={1.3} />
          <Path d={bb.sheen} fill="none" stroke="#FFFFFF" strokeWidth={1.4} strokeLinecap="round" opacity={night ? 0.08 : 0.35} />
        </G>
      ))}
      <Path opacity={1 - peel * 0.6} d={vents} fill={state.vent > 0 ? 'rgba(242,201,76,0.38)' : glassLook.roofA} stroke={state.vent > 0 ? '#F2C94C' : glassLook.frame} strokeWidth={1} />
      {air ? <Path d={air} fill="none" stroke="#DDEFF5" strokeWidth={1.5} strokeLinecap="round" strokeDasharray="5 7" strokeDashoffset={-(hr * 40) % 24} opacity={0.8} /> : null}

      {/* 바깥 벽 · 기초 · 출입문 */}
      {g.doorNear ? doorEl : null}
      {g.bays.map((bb, i) => (
        <G key={`wall${i}`}>
          <G opacity={1 - peel * 0.8}>
            {bb.wall ? <Path d={bb.wall} fill={P.glassWall} stroke={P.glassWallEdge} strokeWidth={0.9} /> : null}
            {bb.rollBar ? <Path d={bb.rollBar} stroke={light ? '#7B8A80' : '#9DB0A0'} strokeWidth={1.6} strokeLinecap="round" /> : null}
            <Path d={bb.front} fill={glassLook.front} stroke={P.glassFrontEdge} strokeWidth={1} />
          </G>
          <Path d={bb.base} fill={light ? '#B9B6AA' : '#4A4F47'} />
        </G>
      ))}

      {/* 바깥 난방기 (히트펌프 실외기·온풍기) — 켜지면 팬이 빨리 돌고 더운 공기가 관으로 들어감 */}
      {g.heaterNear ? heaterEl : null}

      {/* 양액기 (수경) · CO2 공급기 */}
      {g.nutriNear ? nutriEl : null}
      {state.co2 ? (
        <G>
          <Path d={g.co2.top} fill="#D9DEE2" />
          <Path d={g.co2.front} fill="#A9B3BA" />
          <Path d={g.co2.side} fill="#8A959D" />
          {co2On ? [0, 1, 2].map((i) => { const t = (hr * 3 + i / 3) % 1; return <Circle key={i} cx={g.co2.out[0] + Math.sin(t * 6 + i) * 3} cy={g.co2.out[1] - t * g.k * 0.4} r={g.k * (0.02 + t * 0.05)} fill="#CFE3D8" opacity={0.55 * (1 - t)} />; }) : null}
        </G>
      ) : null}

      {/* 유동팬: 처마 아래 매달려 돌며 공기를 섞음 */}
      {state.fan !== false ? g.fans.map((f, i) => (
        <G key={`fan${i}`} opacity={1 - peel * 0.2}>
          <Circle cx={f[0]} cy={f[1]} r={fanR} fill={light ? 'rgba(60,72,80,0.85)' : 'rgba(30,38,44,0.9)'} stroke={light ? '#5C6B74' : '#9DB0BA'} strokeWidth={0.5} />
          <Path d={blades(f, fanR * 0.85, hr * 3000 + i * 40)} fill={light ? '#D6DEE2' : '#B8C6CC'} />
          {zoom > 1.3 ? <Path d={`M${(f[0] + fanR * 1.2).toFixed(1)} ${f[1].toFixed(1)} q4 -1.5 8 0 M${(f[0] + fanR * 1.2).toFixed(1)} ${(f[1] + 2).toFixed(1)} q4 -1.5 8 0`} fill="none" stroke="#DDEFF5" strokeWidth={0.5} strokeDasharray="2 2" strokeDashoffset={-(hr * 120) % 8} opacity={0.8} /> : null}
        </G>
      )) : null}

      {/* 돌아가는 기계 이름표 (확대해도 글자 크기가 그대로) */}
      {tags.map((t) => (
        <G key={t.text}>
          <Rect x={t.p[0] - (t.text.length * fs * 0.5 + fs * 0.6)} y={t.p[1] - fs * 2.3} width={t.text.length * fs + fs * 1.2} height={fs * 1.5} rx={fs * 0.75} fill={light ? 'rgba(255,255,255,0.88)' : 'rgba(10,18,13,0.78)'} stroke={t.c} strokeWidth={fs * 0.08} />
          <SvgText x={t.p[0]} y={t.p[1] - fs * 1.15} fontSize={fs} fill={light ? '#1C2A1F' : '#E6EFE4'} textAnchor="middle" fontWeight="bold">{t.text}</SvgText>
        </G>
      ))}
      {dark > 0 ? <Rect x={-20} y={-900} width={VB_W + 40} height={2000} fill="#05080A" opacity={light ? dark * 0.35 : dark * 0.25} /> : null}
    </Svg>
  );
}

export const GreenhouseArt = memo(GreenhouseArtBase);
