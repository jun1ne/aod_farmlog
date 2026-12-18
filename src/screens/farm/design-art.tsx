/**
 * 설계 화면 온실 그림 (담당: 최준원) — 화면 시안 "1 새 스마트팜 설계"의 geometry()를 그대로 옮김
 * 방식·면적·온실·피복·재배·장비·작물·작형을 바꾸면 온실이 다시 솟아오르고 장비가 차례로 내려앉음.
 */
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import type { CropId, FarmPlan } from '@/sim/farm-plan';

import { P, useThemeMode } from './ui';

export const ART_W = 390, ART_H = 236;

/** 작물 그림 값 (열매 색·키·열매 크기, 딸기는 낮게, 오이는 길쭉하게) */
const CROP_ART: Record<CropId, { fruit: string; h: number; r: number; low?: boolean; long?: boolean }> = {
  tomato: { fruit: '#E0573A', h: 0.36, r: 0.028 },
  cherry: { fruit: '#E8484A', h: 0.36, r: 0.018 },
  strawberry: { fruit: '#E8384F', h: 0.12, r: 0.03, low: true },
  paprika: { fruit: '#F2B33A', h: 0.42, r: 0.034 },
  cucumber: { fruit: '#6DBA4E', h: 0.38, r: 0.02, long: true },
};

type Pt = [number, number];

export function designGeometry(plan: FarmPlan) {
  const rent = plan.mode === 'rent';
  const multi = rent || plan.structure === 'multi', glass = !rent && plan.cover === 'glass';
  const big = !rent && plan.area >= 3000;
  const N = multi ? (big ? 5 : 3) : big ? 3 : 1;
  const W = 1, gap = multi ? 0 : 0.32, L = big ? 3.3 : 2.6, h = glass ? 0.55 : 0.45, R = glass ? 0.26 : 0.38;
  const X = N * W + (N - 1) * gap;
  const k = Math.min(60, 300 / ((X + L) * 0.866));
  const a = 0.866 * k, b = 0.5 * k;
  const cx = 195 - ((X - L) / 2) * a;
  const cy = 118 - ((X + L) * b - (h + R) * k) / 2 + 6;
  const P = (x: number, y: number, z: number): Pt => [cx + (x - y) * a, cy + (x + y) * b - z * k];
  const f = (n: number) => n.toFixed(1);
  const pt = (p: Pt) => `${f(p[0])} ${f(p[1])}`;
  const poly = (ps: Pt[]) => `M${ps.map(pt).join(' L')} Z`;
  const line = (ps: Pt[]) => `M${ps.map(pt).join(' L')}`;
  const circ = (p: Pt, r: number) => `M${f(p[0] - r)} ${f(p[1])} a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0 a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0`;
  const prof = (t: number) => (glass ? 1 - Math.abs(((t * 2) % 1) * 2 - 1) : Math.sin(Math.PI * t));
  const arch = (x0: number, y: number) => {
    const o: Pt[] = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; o.push(P(x0 + t * W, y, h + R * (i === 8 && glass ? 0 : prof(t)))); }
    return o;
  };
  const box = (x: number, y: number, z: number, w: number, d: number, hh: number) => ({
    top: poly([P(x, y, z + hh), P(x + w, y, z + hh), P(x + w, y + d, z + hh), P(x, y + d, z + hh)]),
    front: poly([P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + hh), P(x, y + d, z + hh)]),
    side: poly([P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + hh), P(x + w, y, z + hh)]),
  });
  const m = 0.35, gz = -0.14;
  const ground = {
    top: poly([P(-m, -m, 0), P(X + m, -m, 0), P(X + m, L + m, 0), P(-m, L + m, 0)]),
    front: poly([P(-m, L + m, 0), P(X + m, L + m, 0), P(X + m, L + m, gz), P(-m, L + m, gz)]),
    right: poly([P(X + m, -m, 0), P(X + m, L + m, 0), P(X + m, L + m, gz), P(X + m, -m, gz)]),
  };
  const bays: {
    floor: string; back: string; front: string; door: string; wall: string;
    stems: string; fruits: string; roofA: string; roofB: string; frame: string; ridges: string; gutters: string;
    ox: number; oy: number; delay: number;
  }[] = [];
  let vents = '', drip = '';
  const hydro = plan.method === 'hydro';
  const cr = CROP_ART[plan.crop];
  for (let i = 0; i < N; i++) {
    const x0 = i * (W + gap), A0 = arch(x0, 0), AL = arch(x0, L);
    let stems = '', fruits = '', roofA = '', roofB = '', frame = '', ridges = '', gutters = '';
    const ph = cr.h, z0 = cr.low ? 0.1 : hydro ? 0.07 : 0.02;
    [x0 + 0.28, x0 + 0.72].forEach((rx, ri) => {
      ridges += line([P(rx, 0.12, 0.01), P(rx, L - 0.08, 0.01)]) + ' ';
      gutters += line([P(rx, 0.12, 0.06), P(rx, L - 0.08, 0.06)]) + ' ';
      let n = 0;
      if (cr.low) gutters += line([P(rx, 0.12, 0.09), P(rx, L - 0.08, 0.09)]) + ' ';
      for (let y = 0.25; y < L - 0.1; y += cr.low ? 0.18 : 0.3) {
        stems += line([P(rx, y, z0), P(rx, y, z0 + ph)]) + ' ';
        if (cr.long) {
          if ((n + ri) % 2 === 0) fruits += line([P(rx + 0.03, y, z0 + ph * 0.55), P(rx + 0.03, y, z0 + ph * 0.25)]) + ' ';
        } else {
          if ((n + ri) % 2 === 0) fruits += circ(P(rx + 0.03, y, z0 + ph * 0.4), k * cr.r) + ' ';
          if ((n + ri) % 3 === 0) fruits += circ(P(rx - 0.03, y, z0 + ph * 0.66), k * cr.r * 0.85) + ' ';
        }
        n++;
      }
      drip += line([P(rx, 0.12, z0), P(rx, L - 0.08, z0)]) + ' ';
    });
    for (let s = 0; s < 8; s++) { const q = poly([A0[s], A0[s + 1], AL[s + 1], AL[s]]) + ' '; if (s < 4) roofB += q; else roofA += q; }
    const ribs = glass ? 8 : 6;
    for (let j = 1; j < ribs; j++) frame += line(arch(x0, (L * j) / ribs)) + ' ';
    if (glass) frame += line([P(x0 + 0.25, 0, h + R), P(x0 + 0.25, L, h + R)]) + ' ' + line([P(x0 + 0.75, 0, h + R), P(x0 + 0.75, L, h + R)]) + ' ';
    else frame += line([P(x0 + 0.5, 0, h + R), P(x0 + 0.5, L, h + R)]) + ' ';
    frame += line([P(x0, 0, h), P(x0, L, h)]) + ' ' + line([P(x0 + W, 0, h), P(x0 + W, L, h)]) + ' ';
    frame += line([P(x0, L, 0), P(x0, L, h)]) + ' ' + line([P(x0 + W, L, 0), P(x0 + W, L, h)]);
    const last = i === N - 1 || !multi;
    const base = P(x0 + 0.5, L, 0);
    bays.push({
      floor: poly([P(x0, 0, 0), P(x0 + W, 0, 0), P(x0 + W, L, 0), P(x0, L, 0)]),
      back: poly([P(x0, 0, 0), P(x0 + W, 0, 0), ...A0.slice().reverse()]),
      front: poly([P(x0, L, 0), P(x0 + W, L, 0), ...AL.slice().reverse()]),
      door: (multi ? i === 1 || N === 1 : true) ? poly([P(x0 + 0.4, L, 0), P(x0 + 0.6, L, 0), P(x0 + 0.6, L, 0.3), P(x0 + 0.4, L, 0.3)]) : '',
      wall: last ? poly([P(x0 + W, 0, 0), P(x0 + W, L, 0), P(x0 + W, L, h), P(x0 + W, 0, h)]) : '',
      stems, fruits, roofA, roofB, frame, ridges, gutters,
      ox: base[0], oy: base[1], delay: i * 0.16,
    });
    const vz = h + R;
    if (glass) vents += poly([P(x0 + 0.25, L * 0.3, vz), P(x0 + 0.25, L * 0.7, vz), P(x0 + 0.4, L * 0.7, vz + 0.08), P(x0 + 0.4, L * 0.3, vz + 0.08)]) + ' ';
    else vents += poly([P(x0 + 0.5, L * 0.3, vz), P(x0 + 0.5, L * 0.75, vz), P(x0 + 0.7, L * 0.75, vz + 0.1), P(x0 + 0.7, L * 0.3, vz + 0.1)]) + ' ';
  }
  const ring = P(0.5, L * 0.5, 0.44), heat = P(X + 0.21, L - 0.12, 0.12);
  const curtainL = P(0, 0, h), shadeL = P(-0.04, 0, h + R + 0.12);
  return {
    ground, bays, stemW: k * 0.085, ridgeW: k * 0.12, gutW: k * 0.07, crop: cr, glass, hydro,
    eq: {
      vents, drip,
      pole: line([P(0.5, L * 0.5, 0), P(0.5, L * 0.5, 0.38)]),
      sensor: box(0.46, L * 0.5 - 0.04, 0.38, 0.08, 0.08, 0.06),
      ringX: ring[0], ringY: ring[1],
      curtain: poly([P(0, 0, h), P(X, 0, h), P(X, L, h), P(0, L, h)]), curtainX: curtainL[0],
      heater: box(X + 0.12, L - 0.42, 0, 0.18, 0.3, 0.24), heatX: heat[0], heatY: heat[1],
      co2: box(0.12, L - 0.36, 0, 0.13, 0.13, 0.34),
      nutri: box(X + 0.12, 0.2, 0, 0.22, 0.32, 0.26),
      shade: poly([P(-0.04, 0, h + R + 0.12), P(X + 0.04, 0, h + R + 0.12), P(X + 0.04, L, h + R + 0.12), P(-0.04, L, h + R + 0.12)]), shadeX: shadeL[0],
    },
  };
}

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

/**
 * @param t 온실을 다시 세운 뒤 흐른 초 (0부터)
 * @param equipT 장비가 나타나기 시작한 뒤 흐른 초 (음수면 아직 안 보임)
 */
export function DesignArt({ plan, t, equipT, width }: { plan: FarmPlan; t: number; equipT: number; width: number }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  const mode = useThemeMode();
  const g = designGeometry(plan);
  const rent = plan.mode === 'rent';
  // 고른 장비만 그림 (임대형은 다 갖춘 온실)
  const has = (k: 'vent' | 'irr' | 'curtain' | 'co2' | 'screen') =>
    rent || (k === 'curtain' ? plan.curtain !== 'none' : k === 'screen' ? plan.curtain === 'peAl2' : plan.equip[k]);
  const heater = rent || plan.heat === 'oil' || plan.heat === 'hp';
  const warm = plan.season === 'spring' || plan.season === 'summer';
  const spring = plan.season === 'spring';
  const light = mode === 'light';
  const cv = g.glass
    ? light
      ? { panel: 'rgba(225,240,248,0.35)', roofA: 'rgba(225,240,248,0.45)', roofB: 'rgba(240,248,252,0.7)', front: 'rgba(225,240,248,0.45)', frame: 'rgba(60,100,120,0.75)', frameW: 1.1, edge: 'rgba(60,100,120,0.6)', edgeStrong: 'rgba(50,90,110,0.9)' }
      : { panel: 'rgba(200,230,245,0.08)', roofA: 'rgba(200,230,245,0.14)', roofB: 'rgba(200,230,245,0.24)', front: 'rgba(200,230,245,0.14)', frame: 'rgba(220,235,240,0.7)', frameW: 1.1, edge: 'rgba(220,235,240,0.6)', edgeStrong: 'rgba(235,245,250,0.9)' }
    : { panel: P.glassWall, roofA: P.glassRoofA, roofB: P.glassRoofB, front: P.glassFront, frame: P.glassFrame, frameW: 1, edge: P.glassWallEdge, edgeStrong: P.glassFrontEdge };
  const cr = g.crop;
  const showEq = equipT >= 0;
  const et = Math.max(0, equipT);
  const s = width / ART_W;
  return (
    <Svg width={width} height={ART_H * s} viewBox={`0 0 ${ART_W} ${ART_H}`}>
      <Rect x={0} y={0} width={ART_W} height={ART_H} fill={warm ? P.skyWarm : P.skyCool} />
      <Circle cx={spring ? 340 : 50} cy={spring ? 34 : 58} r={14} fill={spring ? '#F4EBC0' : '#E89A4A'} opacity={0.85} />
      <Path d={g.ground.right} fill={P.groundSide} />
      <Path d={g.ground.front} fill={P.groundFront} />
      <Path d={g.ground.top} fill={P.groundTop} stroke={P.groundEdge} strokeWidth={1} />
      {g.bays.map((bay, i) => {
        const p = easeOut(clamp01((t - bay.delay) / 0.75));
        const sy = 0.1 + 0.9 * p, ty = 40 * (1 - p);
        return (
          <G key={i} opacity={clamp01((t - bay.delay) / 0.3)} transform={`translate(${bay.ox.toFixed(1)} ${(bay.oy + ty).toFixed(1)}) scale(1 ${sy.toFixed(3)}) translate(${(-bay.ox).toFixed(1)} ${(-bay.oy).toFixed(1)})`}>
            <Path d={bay.floor} fill={g.hydro ? (light ? '#D5E0D8' : '#2A3A30') : light ? '#D9CDB0' : '#2B2A1E'} />
            <Path d={bay.ridges} fill="none" stroke="#4A3A28" strokeWidth={g.ridgeW} strokeLinecap="round" opacity={g.hydro ? 0 : 0.9} />
            <Path d={bay.back} fill={cv.panel} stroke={cv.edge} strokeWidth={1} />
            <Path d={bay.gutters} fill="none" stroke="#E6ECE4" strokeWidth={g.gutW} strokeLinecap="round" opacity={g.hydro || cr.low ? 0.95 : 0} />
            <Path d={bay.stems} fill="none" stroke="#3E7B3A" strokeWidth={g.stemW} strokeLinecap="round" />
            <Path d={bay.fruits} fill={cr.long ? 'none' : cr.fruit} stroke={cr.long ? cr.fruit : 'none'} strokeWidth={cr.long ? g.stemW * 1.3 : 0} strokeLinecap="round" />
            <Path d={bay.roofA} fill={cv.roofA} />
            <Path d={bay.roofB} fill={cv.roofB} />
            <Path d={bay.frame} fill="none" stroke={cv.frame} strokeWidth={cv.frameW} />
            {bay.wall ? <Path d={bay.wall} fill={cv.panel} stroke={cv.edge} strokeWidth={1} /> : null}
            <Path d={bay.front} fill={cv.front} stroke={cv.edgeStrong} strokeWidth={1.2} />
            {bay.door ? <Path d={bay.door} fill={light ? 'rgba(28,42,31,0.25)' : 'rgba(14,23,17,0.55)'} stroke={cv.edgeStrong} strokeWidth={1} /> : null}
          </G>
        );
      })}
      {showEq ? (
        <>
          {/* 천창·센서 */}
          {has('vent') ? <Drop t={et} delay={0}><Path d={g.eq.vents} fill="rgba(242,201,76,0.35)" stroke="#F2C94C" strokeWidth={1.2} /></Drop> : null}
          <Drop t={et} delay={0.15}>
            <Path d={g.eq.pole} stroke="#CFE3C4" strokeWidth={1.5} />
            <Path d={g.eq.sensor.top} fill="#E8EFE4" />
            <Path d={g.eq.sensor.front} fill="#9FB39A" />
            <Path d={g.eq.sensor.side} fill="#BFD0BA" />
            <Circle cx={g.eq.ringX} cy={g.eq.ringY} r={8 * (0.4 + 1.4 * ((et % 1.8) / 1.8))} fill="none" stroke={P.accent} strokeWidth={1.5} opacity={0.9 * (1 - (et % 1.8) / 1.8)} />
          </Drop>
          {/* 보온커튼·점적 관수·난방기 */}
          {has('curtain') ? (
            <Unfold t={et} delay={0.1} x0={g.eq.curtainX}>
              <Path d={g.eq.curtain} fill="rgba(236,220,180,0.28)" stroke="rgba(236,220,180,0.75)" strokeWidth={1} />
            </Unfold>
          ) : null}
          {has('irr') ? (
            <Drop t={et} delay={0.3}>
              <Path d={g.eq.drip} fill="none" stroke="#6EC1F0" strokeWidth={1.4} strokeDasharray="4 4" strokeDashoffset={-((et / 0.8) * 16) % 16} />
            </Drop>
          ) : null}
          {heater ? (
            <>
              <Drop t={et} delay={0.45}>
                <Path d={g.eq.heater.top} fill="#DCE4E8" />
                <Path d={g.eq.heater.front} fill="#AEBBC2" />
                <Path d={g.eq.heater.side} fill="#808E96" />
                <Circle
                  cx={g.eq.heatX}
                  cy={g.eq.heatY}
                  r={4.5}
                  fill="none"
                  stroke="#3B4A52"
                  strokeWidth={2}
                  strokeDasharray="3 2"
                  transform={`rotate(${((et * 360) % 360).toFixed(0)} ${g.eq.heatX.toFixed(1)} ${g.eq.heatY.toFixed(1)})`}
                />
                <Circle cx={g.eq.heatX} cy={g.eq.heatY} r={13} fill="#E8A33A" opacity={0.22 * (0.55 + 0.45 * (0.5 + 0.5 * Math.sin((et / 1.6) * Math.PI * 2)))} />
              </Drop>
            </>
          ) : null}
          {/* 수경: 양액기 */}
          {g.hydro && has('irr') ? (
            <Drop t={et} delay={0.2}>
              <Path d={g.eq.nutri.top} fill="#8DB6D6" />
              <Path d={g.eq.nutri.front} fill="#4B7FA6" />
              <Path d={g.eq.nutri.side} fill="#355E7D" />
            </Drop>
          ) : null}
          {/* CO2 발생기·알루미늄 스크린 */}
          {has('co2') ? (
            <Drop t={et} delay={0}>
              <Path d={g.eq.co2.top} fill="#D3DCD6" />
              <Path d={g.eq.co2.front} fill="#9AA7A0" />
              <Path d={g.eq.co2.side} fill="#6E7A74" />
            </Drop>
          ) : null}
          {has('screen') ? (
            <Unfold t={et} delay={0.3} x0={g.eq.shadeX}>
              <Path d={g.eq.shade} fill={light ? 'rgba(40,60,45,0.25)' : 'rgba(10,18,12,0.5)'} stroke={light ? 'rgba(47,122,52,0.7)' : 'rgba(159,210,126,0.6)'} strokeWidth={1} strokeDasharray="3 3" />
            </Unfold>
          ) : null}
        </>
      ) : null}
    </Svg>
  );
}
