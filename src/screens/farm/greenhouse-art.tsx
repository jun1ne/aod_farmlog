/**
 * 움직이는 스마트팜 온실 그림 (담당: 최준원). 화면 시안 2·3번의 등각 투영 온실을 옮김.
 * 시각(hour)에 따라 하늘·해·달·별이 바뀌고, 제어 상태에 따라 천창·커튼·난방·관수가 움직임.
 * 작물은 화방 상태(꽃눈·꽃·초록 열매·익는 중)와 생육 진행(prog)으로 그림.
 */
import { memo, useMemo } from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import type { TrussView } from '@/sim/season';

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
  /** 0~1 작물 키 */
  prog: number;
  trusses: TrussView[];
  /** 병해충 발생 (잎에 벌레 점) */
  bugs?: boolean;
  humid?: boolean;
};

const N = 3, W = 1, L = 2.6, H = 0.45, R = 0.38, X = 3;

function makeGeo(width: number, height: number, k: number, cxShift: number) {
  const a = 0.866 * k, b = 0.5 * k;
  const cx = width / 2 + cxShift - ((X - L) / 2) * a;
  const cy = height * 0.62 - ((X + L) * b - (H + R) * k) / 2;
  const P = (x: number, y: number, z: number): [number, number] => [cx + (x - y) * a, cy + (x + y) * b - z * k];
  const f = (n: number) => n.toFixed(1);
  const pt = (p: [number, number]) => `${f(p[0])} ${f(p[1])}`;
  const poly = (ps: [number, number][]) => `M${ps.map(pt).join(' L')} Z`;
  const line = (ps: [number, number][]) => `M${ps.map(pt).join(' L')}`;
  const arch = (x0: number, y: number) => {
    const o: [number, number][] = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; o.push(P(x0 + t * W, y, H + R * Math.sin(Math.PI * t))); }
    return o;
  };
  let floor = '', back = '', front = '', roofA = '', roofB = '', frame = '', drip = '';
  const plants: { rx: number; y: number }[] = [];
  for (let i = 0; i < N; i++) {
    const x0 = i * W, A0 = arch(x0, 0), AL = arch(x0, L);
    floor += poly([P(x0, 0, 0), P(x0 + W, 0, 0), P(x0 + W, L, 0), P(x0, L, 0)]) + ' ';
    back += poly([P(x0, 0, 0), P(x0 + W, 0, 0), ...A0.slice().reverse()]) + ' ';
    front += poly([P(x0, L, 0), P(x0 + W, L, 0), ...AL.slice().reverse()]) + ' ';
    [x0 + 0.28, x0 + 0.72].forEach((rx) => {
      for (let y = 0.25; y < L - 0.1; y += 0.3) plants.push({ rx, y });
      drip += line([P(rx, 0.12, 0.02), P(rx, L - 0.08, 0.02)]) + ' ';
    });
    for (let s = 0; s < 8; s++) { const q = poly([A0[s], A0[s + 1], AL[s + 1], AL[s]]) + ' '; if (s < 4) roofB += q; else roofA += q; }
    for (let j = 1; j < 6; j++) frame += line(arch(x0, (L * j) / 6)) + ' ';
    frame += line([P(x0 + 0.5, 0, H + R), P(x0 + 0.5, L, H + R)]) + ' ' + line([P(x0, L, 0), P(x0, L, H)]) + ' ';
  }
  const m = 0.35, gz = -0.14;
  const box = (x: number, y: number, z: number, w: number, d: number, hh: number) => ({
    top: poly([P(x, y, z + hh), P(x + w, y, z + hh), P(x + w, y + d, z + hh), P(x, y + d, z + hh)]),
    front: poly([P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + hh), P(x, y + d, z + hh)]),
    side: poly([P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + hh), P(x + w, y, z + hh)]),
  });
  let warm = '';
  [0, 0.35, 0.7].forEach((o) => {
    warm += line([P(X + 0.08, L - 0.3 - o * 0.3, 0.14), P(X - 0.5, L - 0.5 - o * 0.5, 0.2 + o * 0.04), P(X - 1.3, L - 0.8 - o * 0.6, 0.16), P(X - 2.1, L - 1.0 - o * 0.6, 0.2)]) + ' ';
  });
  return {
    P, poly, line, k, plants,
    ground: {
      top: poly([P(-m, -m, 0), P(X + m, -m, 0), P(X + m, L + m, 0), P(-m, L + m, 0)]),
      front: poly([P(-m, L + m, 0), P(X + m, L + m, 0), P(X + m, L + m, gz), P(-m, L + m, gz)]),
      right: poly([P(X + m, -m, 0), P(X + m, L + m, 0), P(X + m, L + m, gz), P(X + m, -m, gz)]),
    },
    floor, back, front, roofA, roofB, frame, drip, warm,
    curtain: poly([P(0, 0, H), P(X, 0, H), P(X, L, H), P(0, L, H)]),
    wall: poly([P(X, 0, 0), P(X, L, 0), P(X, L, H), P(X, 0, H)]),
    sensor: P(0.5, L * 0.5, 0.42),
    hp: box(X + 0.12, L - 0.42, 0, 0.18, 0.3, 0.24),
    hpC: P(X + 0.21, L - 0.12, 0.12),
  };
}

const SKY_DARK: [number, string][] = [[0, '#0A120D'], [5, '#0A120D'], [6, '#3B2A1F'], [7.5, '#15261B'], [16.5, '#15261B'], [18, '#3B2A1F'], [19.5, '#0A120D'], [24, '#0A120D']];
function mix(c1: string, c2: string, t: number) {
  return '#' + [0, 2, 4].map((i) => Math.round(parseInt(c1.substr(1 + i, 2), 16) * (1 - t) + parseInt(c2.substr(1 + i, 2), 16) * t).toString(16).padStart(2, '0')).join('');
}
/** 밝은 판: 낮 하늘은 밝게, 밤은 남색 */
const SKY_LIGHT: [number, string][] = [[0, '#1E2A33'], [5, '#1E2A33'], [6, '#E9C9A8'], [7.5, '#DDEBF2'], [16.5, '#DDEBF2'], [18, '#E9C9A8'], [19.5, '#1E2A33'], [24, '#1E2A33']];
export function skyAt(hr: number, light = false) {
  const SKY = light ? SKY_LIGHT : SKY_DARK;
  for (let i = 0; i < SKY.length - 1; i++) if (hr >= SKY[i][0] && hr < SKY[i + 1][0]) return mix(SKY[i][1], SKY[i + 1][1], (hr - SKY[i][0]) / (SKY[i + 1][0] - SKY[i][0]));
  return SKY[0][1];
}

const TRUSS_COLOR: Record<TrussView['state'], [string, number] | null> = {
  '아직': null, '꽃눈': ['#B9C9B4', 0.012], '꽃 · 착과': ['#F2C94C', 0.016], '초록 열매': ['#6FAE48', 0.02], '익는 중': ['#E0573A', 0.024], '수확': null,
};

function circ(p: [number, number], r: number) {
  const f = (n: number) => n.toFixed(1);
  return `M${f(p[0] - r)} ${f(p[1])} a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0 a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0`;
}

function GreenhouseArtBase({ state, width = 390, height = 230, k = 56, shift = 0 }: { state: ArtState; width?: number; height?: number; k?: number; shift?: number }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  const g = useMemo(() => makeGeo(width, height, k, shift), [width, height, k, shift]);
  const { hour: hr } = state;
  const night = hr < 6 || hr >= 18;
  const light = useThemeMode() === 'light';
  const sky = skyAt(hr, light);
  const arc = (t: number): [number, number] => [24 + t * (width - 48), height * 0.4 - Math.sin(Math.PI * t) * height * 0.31];
  const ts = (hr - 6) / 12, tm = (((hr - 18 + 24) % 24)) / 12;
  const sunUp = ts > 0 && ts < 1, moonUp = tm > 0 && tm < 1;
  const sp = arc(Math.min(1, Math.max(0, ts))), mp = arc(Math.min(1, Math.max(0, tm)));
  const sunFade = sunUp ? Math.min(1, Math.sin(Math.PI * ts) * 4) : 0;
  const moonFade = moonUp ? Math.min(1, Math.sin(Math.PI * tm) * 4) : 0;

  // 작물: 줄기 높이와 화방 점
  const stemTop = 0.1 + 0.2 * state.prog;
  let stems = '';
  const dots: Record<string, string> = {};
  const shown = state.trusses.filter((t) => TRUSS_COLOR[t.state]).slice(0, 3);
  g.plants.forEach(({ rx, y }) => {
    stems += g.line([g.P(rx, y, 0.02), g.P(rx, y, stemTop)]) + ' ';
    shown.forEach((t, i) => {
      const c = TRUSS_COLOR[t.state]!;
      const z = Math.min(stemTop - 0.02, 0.06 + i * 0.06);
      dots[c[0]] = (dots[c[0]] ?? '') + circ(g.P(rx + (i % 2 ? -0.03 : 0.03), y, z), g.k * c[1]) + ' ';
    });
  });
  let bugs = '';
  if (state.bugs) g.plants.forEach(({ rx, y }, i) => { if (i % 2 === 0) bugs += circ(g.P(rx + 0.02, y, stemTop - 0.03), 1.6) + ' '; });

  // 천창
  const z = H + R;
  let vents = '';
  for (let i = 0; i < 3; i++) vents += g.poly([g.P(i + 0.5, L * 0.3, z), g.P(i + 0.5, L * 0.75, z), g.P(i + 0.7, L * 0.75, z + state.vent * 0.16), g.P(i + 0.7, L * 0.3, z + state.vent * 0.16)]) + ' ';
  // 천창으로 빠져나가는 바람
  let air = '';
  if (state.vent > 0) {
    const open = state.vent * 0.16;
    for (let i = 0; i < 3; i++) [0.4, 0.6].forEach((tt) => {
      const a = g.P(i + 0.65, L * tt, z + open), b2 = g.P(i + 0.75, L * tt, z + open + 0.5);
      air += `M${a[0].toFixed(1)} ${a[1].toFixed(1)} Q${(a[0] + 10).toFixed(1)} ${((a[1] + b2[1]) / 2).toFixed(1)} ${b2[0].toFixed(1)} ${b2[1].toFixed(1)} `;
    });
  }
  const ringP = (hr * 0.55) % 1;
  // 물방울: 점적 줄 위에서 시간에 따라 떨어짐
  let drops = '';
  if (state.watering) {
    const ph = (hr * 30) % 1;
    g.plants.forEach(({ rx, y }, i) => {
      if (i % 2) return;
      const p = g.P(rx + 0.02, y, 0.03 + 0.08 * (1 - ((ph + i * 0.13) % 1)));
      drops += circ(p, 1.4) + ' ';
    });
  }
  const stars = [[40, 30], [90, 18], [150, 40], [210, 22], [270, 34], [330, 14]];

  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
      <Rect x={0} y={0} width={width} height={height} fill={sky} />
      {night ? stars.map(([x, y], i) => <Circle key={i} cx={(x / 390) * width} cy={y} r={1.1} fill="#DDE6F0" opacity={0.5 + 0.4 * Math.abs(Math.sin(hr * 3 + i))} />) : null}
      <Circle cx={sp[0]} cy={sp[1]} r={20} fill="#F4EBC0" opacity={0.18 * sunFade} />
      <Circle cx={sp[0]} cy={sp[1]} r={11} fill={Math.sin(Math.PI * Math.max(0, ts)) < 0.35 ? '#F2A65A' : '#F4EBC0'} opacity={0.9 * sunFade} />
      <Circle cx={mp[0]} cy={mp[1]} r={10} fill="#DDE6F0" opacity={0.9 * moonFade} />
      <Circle cx={mp[0] + 5} cy={mp[1] - 4} r={8.5} fill={sky} opacity={0.9 * moonFade} />
      <Path d={g.ground.top} fill={P.groundTop} stroke={P.groundEdge} strokeWidth={1} />
      <Path d={g.ground.front} fill={P.groundFront} />
      <Path d={g.ground.right} fill={P.groundSide} />
      <Path d={g.floor} fill={P.floor} />
      <Path d={g.drip} stroke="#4A90B8" strokeWidth={1} opacity={state.watering ? 1 : 0.35} fill="none" />
      <Path d={g.back} fill={P.glassBack} stroke={P.glassBackEdge} strokeWidth={1} />
      <Path d={stems} stroke="#3E7B3A" strokeWidth={g.k * 0.07} strokeLinecap="round" fill="none" />
      {Object.entries(dots).map(([c, d]) => <Path key={c} d={d} fill={c} />)}
      {bugs ? <Path d={bugs} fill="#B7D46A" stroke="#556B2F" strokeWidth={0.6} /> : null}
      {drops ? <Path d={drops} fill="#6EC1F0" /> : null}
      {state.heatOn ? <Path d={g.warm} stroke="#E8A33A" strokeWidth={2} fill="none" opacity={0.7} strokeDasharray="6 5" strokeDashoffset={-(hr * 200) % 22} /> : null}
      {state.humid && night ? [[0.8, 1.0], [1.8, 1.6], [2.4, 0.7]].map((q, i) => { const p = g.P(q[0], q[1], 0.3); return <Ellipse key={i} cx={p[0]} cy={p[1]} rx={26} ry={9} fill="#DDE6F0" opacity={0.08 + 0.04 * Math.sin(hr * 2 + i)} />; }) : null}
      <Path d={g.curtain} fill="rgba(236,220,180,0.34)" stroke="rgba(236,220,180,0.8)" strokeWidth={1} opacity={state.curtain ? 1 : 0} />
      <Path d={g.roofA} fill={P.glassRoofA} />
      <Path d={g.roofB} fill={P.glassRoofB} />
      <Path d={g.frame} fill="none" stroke={P.glassFrame} strokeWidth={1} />
      <Path d={vents} fill={state.vent > 0 ? 'rgba(242,201,76,0.35)' : P.glassRoofA} stroke={state.vent > 0 ? '#F2C94C' : P.glassFrame} strokeWidth={1.1} />
      {air ? <Path d={air} fill="none" stroke="#DDEFF5" strokeWidth={1.6} strokeLinecap="round" strokeDasharray="5 7" strokeDashoffset={-(hr * 40) % 24} opacity={0.8} /> : null}
      <Path d={g.wall} fill={P.glassWall} stroke={P.glassWallEdge} strokeWidth={1} />
      <Path d={g.front} fill={P.glassFront} stroke={P.glassFrontEdge} strokeWidth={1.1} />
      <Circle cx={g.sensor[0]} cy={g.sensor[1]} r={8 * (0.4 + 1.4 * ringP)} fill="none" stroke={P.accent} strokeWidth={1.5} opacity={0.9 * (1 - ringP)} />
      <G opacity={state.heater === false ? 0 : 1}>
        <Path d={g.hp.top} fill="#DCE4E8" />
        <Path d={g.hp.front} fill="#AEBBC2" />
        <Path d={g.hp.side} fill="#808E96" />
        <Circle cx={g.hpC[0]} cy={g.hpC[1]} r={5} fill="none" stroke="#3B4A52" strokeWidth={2} strokeDasharray="3 2" transform={`rotate(${((hr * (state.heatOn ? 2400 : 400)) % 360).toFixed(0)} ${g.hpC[0].toFixed(1)} ${g.hpC[1].toFixed(1)})`} />
        <Circle cx={g.hpC[0]} cy={g.hpC[1]} r={18} fill="#E8A33A" opacity={state.heatOn ? 0.35 : 0} />
      </G>
    </Svg>
  );
}

export const GreenhouseArt = memo(GreenhouseArtBase);
