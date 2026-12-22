/**
 * 온실 그림 공통 뼈대 (담당: 최준원, 12-22 피드백 "더 리얼하게 스마트팜처럼")
 * 설계 화면(DesignArt)과 운영·재생 화면(GreenhouseArt)이 같은 온실을 그리도록 모양·작물 길을 한곳에서 만듦.
 * 등각 투영: x = 동(폭) 방향, y = 길이 방향, z = 높이. 앞 벽은 y = L(왼쪽 아래), 오른쪽 벽은 x = X(오른쪽 아래).
 * 그림 크기는 viewBox 390×240 고정, 화면 폭에 맞춰 늘림.
 */
import type { CropId, FarmPlan } from '@/sim/farm-plan';

export const VB_W = 390, VB_H = 240;
/**
 * 그림 틀이 기본 비율보다 세로로 길면(PC 왼쪽 칸) 보이는 칸을 위아래로 넓힘: y0부터 높이 vh.
 * 온실도 이 칸에 맞춰 커짐 (12-22 "스마트팜은 그대로고 배경만 채우니 이상")
 */
export type FrameBox = { y0: number; vh: number };
export const frameBox = (width: number, height?: number): FrameBox => {
  const vh = height ? Math.max(VB_H, (VB_W * height) / width) : VB_H;
  return { y0: -(vh - VB_H) * 0.55, vh };
};
const BOX0: FrameBox = { y0: 0, vh: VB_H };

export type Pt = [number, number];

export type HouseShape = {
  /** 동 수 */
  bays: number;
  /** 단동(동 사이가 떨어짐) */
  single: boolean;
  glass: boolean;
  hydro: boolean;
  /** 3,300㎡ (길이가 김) */
  big: boolean;
};

/** 설계대로 온실 모양 (임대형은 비닐 연동 3동) */
export function shapeOf(plan: FarmPlan): HouseShape {
  const rent = plan.mode === 'rent';
  const multi = rent || plan.structure === 'multi';
  const big = !rent && plan.area >= 3000;
  return { bays: multi ? (big ? 5 : 3) : big ? 3 : 1, single: !multi, glass: !rent && plan.cover === 'glass', hydro: plan.method === 'hydro', big };
}

/** 작물 그림 값 (열매 색·키·열매 크기, 딸기는 낮게, 오이는 길쭉하게) */
export const CROP_ART: Record<CropId, { fruit: string; h: number; r: number; low?: boolean; long?: boolean }> = {
  tomato: { fruit: '#E0573A', h: 0.4, r: 0.026 },
  cherry: { fruit: '#E8484A', h: 0.4, r: 0.017 },
  strawberry: { fruit: '#E8384F', h: 0.1, r: 0.024, low: true },
  paprika: { fruit: '#F2B33A', h: 0.42, r: 0.032 },
  cucumber: { fruit: '#6DBA4E', h: 0.4, r: 0.02, long: true },
};

const f1 = (n: number) => n.toFixed(1);
const ptS = (p: Pt) => `${f1(p[0])} ${f1(p[1])}`;
export const poly = (ps: Pt[]) => `M${ps.map(ptS).join(' L')} Z`;
export const line = (ps: Pt[]) => `M${ps.map(ptS).join(' L')}`;
export const circ = (p: Pt, r: number) => `M${f1(p[0] - r)} ${f1(p[1])} a${f1(r)} ${f1(r)} 0 1 0 ${f1(2 * r)} 0 a${f1(r)} ${f1(r)} 0 1 0 ${f1(-2 * r)} 0`;
export const oval = (p: Pt, rx: number, ry: number) => `M${f1(p[0] - rx)} ${f1(p[1])} a${f1(rx)} ${f1(ry)} 0 1 0 ${f1(2 * rx)} 0 a${f1(rx)} ${f1(ry)} 0 1 0 ${f1(-2 * rx)} 0`;

export type Bay = {
  floor: string; back: string; front: string; door: string; doorFrame: string;
  roofA: string; roofB: string; sheen: string; frame: string; ridge: string;
  /** 바닥 두둑·배지, 점적 줄, 난방 레일, 유인 줄 */
  beds: string; mulch: string; drip: string; pipes: string; wires: string;
  /** 오른쪽 벽 (단동은 동마다, 연동은 마지막 동만) */
  wall: string; rollBar: string; base: string;
  /** 천창 날개(닫힘 기준 두 점, 열림은 그릴 때 올림) */
  vent: { a: [number, number, number]; b: [number, number, number]; c: [number, number, number]; d: [number, number, number] };
  rows: { rx: number; ys: number[] }[];
  /** 솟아오르기 애니메이션 기준점 */
  ox: number; oy: number;
  x0: number;
};

/**
 * 보는 방향 (12-22 "마우스로 잡고 돌리면 다른 시점으로"). yaw = 좌우로 돈 각도(도, 0 = 기본 등각, 한 바퀴 다 돎),
 * tilt = 내려다보는 정도(1 = 기본, 클수록 위에서). 보는 쪽에 가까운 벽·박공을 골라 앞에 그림
 */
export type Cam = { yaw: number; tilt: number };
export const CAM0: Cam = { yaw: 0, tilt: 1 };
export const TILT_MIN = 0.55, TILT_MAX = 1.75;
/** 각도를 −180~180으로 */
export const wrapYaw = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;
/** 그림 계산을 아끼려고 각도를 조금씩 끊어 씀 (yaw 2°, tilt 0.05) */
export function camKey(cam: Cam) {
  const yaw = wrapYaw(Math.round(cam.yaw / 2) * 2), tilt = Math.round(cam.tilt * 20) / 20;
  return { key: `${yaw}|${tilt}`, cam: { yaw, tilt } };
}

export function houseGeo(shape: HouseShape, crop: CropId = 'tomato', cam: Cam = CAM0, frame: FrameBox = BOX0) {
  const N = shape.bays, W = 1, gap = shape.single ? 0.34 : 0;
  const L = shape.big ? 3.3 : 2.6;
  const h = shape.glass ? 0.55 : 0.47, R = shape.glass ? 0.24 : 0.36;
  const X = N * W + (N - 1) * gap;
  const k0 = Math.min(120, 350 / ((X + L) * 0.866), (frame.vh * 0.8) / ((X + L) * 0.5 + h + R));
  // 온실 가운데를 축으로 돌린 뒤 등각 투영. 크기(k)는 기본 시점에 맞춰 고정 → 돌려도 크기가 안 출렁임
  const yaw = (wrapYaw(cam.yaw) * Math.PI) / 180;
  const tilt = Math.max(TILT_MIN, Math.min(TILT_MAX, cam.tilt));
  const cs = Math.cos(yaw), sn = Math.sin(yaw), mx = X / 2, my = L / 2;
  const zf = 1.1 - 0.1 * tilt;
  // 돌리거나 위에서 내려다보면 그림이 넓어지거나 길어짐 → 틀 밖으로 안 나가게 조금 줄임
  const us = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => [(sx * X) / 2, (sy * L) / 2]).map(([dx, dy]) => [dx * cs - dy * sn, dx * sn + dy * cs]);
  const span = (f: (u: number[]) => number) => Math.max(...us.map(f)) - Math.min(...us.map(f));
  const fit = Math.min(1, ((X + L) * 0.866) / (span((u) => u[0] - u[1]) * 0.866), ((X + L) * 0.5 + h + R) / (span((u) => u[0] + u[1]) * 0.5 * tilt + (h + R) * zf));
  const k = k0 * fit;
  const ox = VB_W / 2, oy = frame.y0 + frame.vh * 0.55 + ((h + R) * k0) / 2;
  const P = (x: number, y: number, z: number): Pt => {
    const dx = x - mx, dy = y - my;
    const ux = dx * cs - dy * sn, uy = dx * sn + dy * cs;
    return [ox + (ux - uy) * 0.866 * k, oy + ((ux + uy) * 0.5 * tilt - z * zf) * k];
  };
  const prof = (t: number) => (shape.glass ? 1 - Math.abs(((t * 2) % 1) * 2 - 1) : Math.sin(Math.PI * t));
  const arch = (x0: number, y: number, lift = 0) => {
    const o: Pt[] = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; o.push(P(x0 + t * W, y, h + lift + R * (i === 8 && shape.glass ? 0 : prof(t)))); }
    return o;
  };
  // 보는 쪽에 가까운 박공(y)·옆벽(x). 깊이 = ux + uy가 클수록 가까움
  const nearY = cs - sn >= 0 ? L : 0, farY = L - nearY;
  const nearX = cs + sn >= 0 ? X : 0;
  const cr = CROP_ART[crop];
  const z0 = cr.low ? 0.1 : shape.hydro ? 0.06 : 0.03;
  const bays: Bay[] = [];
  for (let i = 0; i < N; i++) {
    const x0 = i * (W + gap), A0 = arch(x0, farY), AL = arch(x0, nearY);
    let roofA = '', roofB = '', frame = '', beds = '', mulch = '', drip = '', pipes = '', wires = '';
    const rows: Bay['rows'] = [];
    [x0 + 0.27, x0 + 0.73].forEach((rx) => {
      const ys: number[] = [];
      for (let y = 0.22; y < L - 0.12; y += cr.low ? 0.16 : 0.26) ys.push(y);
      rows.push({ rx, ys });
      beds += line([P(rx, 0.1, z0 * 0.5), P(rx, L - 0.08, z0 * 0.5)]) + ' ';
      if (!shape.hydro) mulch += line([P(rx, 0.1, z0 * 0.5 + 0.01), P(rx, L - 0.08, z0 * 0.5 + 0.01)]) + ' ';
      drip += line([P(rx + 0.03, 0.1, z0 + 0.005), P(rx + 0.03, L - 0.08, z0 + 0.005)]) + ' ';
      [-0.11, 0.11].forEach((d) => { pipes += line([P(rx + d, 0.06, 0.018), P(rx + d, L - 0.04, 0.018)]) + ' '; });
      if (!cr.low) wires += line([P(rx, 0.06, h - 0.02), P(rx, L - 0.04, h - 0.02)]) + ' ';
    });
    for (let s = 0; s < 8; s++) { const q = poly([A0[s], A0[s + 1], AL[s + 1], AL[s]]) + ' '; if (s < 4) roofB += q; else roofA += q; }
    const ribs = shape.big ? 9 : 7;
    for (let j = 1; j < ribs; j++) frame += line(arch(x0, (L * j) / ribs)) + ' ';
    // 처마·기둥
    frame += line([P(x0, 0, h), P(x0, L, h)]) + ' ' + line([P(x0 + W, 0, h), P(x0 + W, L, h)]) + ' ';
    for (let j = 0; j <= ribs; j += 2) frame += line([P(x0 + W, (L * j) / ribs, 0), P(x0 + W, (L * j) / ribs, h)]) + ' ';
    frame += line([P(x0, nearY, 0), P(x0, nearY, h)]) + ' ' + line([P(x0 + W, nearY, 0), P(x0 + W, nearY, h)]) + ' ';
    const peak = shape.glass ? [0.25, 0.75] : [0.5];
    const ridge = peak.map((t) => line([P(x0 + t, 0, h + R), P(x0 + t, L, h + R)])).join(' ');
    const sheenT = shape.glass ? 0.62 : 0.32;
    const sheen = line([P(x0 + sheenT, L * 0.08, h + R * prof(sheenT) + 0.004), P(x0 + sheenT, L * 0.92, h + R * prof(sheenT) + 0.004)]);
    // 가까운 옆벽은 그 쪽 끝 동에, 먼 옆벽은 반대쪽 끝 동에 (단동은 동마다 양쪽)
    const nearEnd = shape.single || (nearX === X ? i === N - 1 : i === 0);
    const farEnd = shape.single || (nearX === X ? i === 0 : i === N - 1);
    const wx = nearX === X ? x0 + W : x0, fx = nearX === X ? x0 : x0 + W;
    const mid = shape.single || N === 1 || i === Math.floor(N / 2);
    const base = P(x0 + 0.5, L, 0);
    const vx = shape.glass ? x0 + 0.25 : x0 + 0.5, vw = shape.glass ? 0.16 : 0.2;
    bays.push({
      floor: poly([P(x0, 0, 0), P(x0 + W, 0, 0), P(x0 + W, L, 0), P(x0, L, 0)]),
      back: poly([P(x0, farY, 0), P(x0 + W, farY, 0), ...A0.slice().reverse()]) + (farEnd ? ' ' + poly([P(fx, 0, 0), P(fx, L, 0), P(fx, L, h), P(fx, 0, h)]) : ''),
      front: poly([P(x0, nearY, 0), P(x0 + W, nearY, 0), ...AL.slice().reverse()]),
      door: mid ? poly([P(x0 + 0.38, L, 0), P(x0 + 0.62, L, 0), P(x0 + 0.62, L, 0.32), P(x0 + 0.38, L, 0.32)]) : '',
      doorFrame: mid ? line([P(x0 + 0.38, L, 0), P(x0 + 0.38, L, 0.32), P(x0 + 0.62, L, 0.32), P(x0 + 0.62, L, 0)]) + ' ' + line([P(x0 + 0.5, L, 0), P(x0 + 0.5, L, 0.32)]) : '',
      roofA, roofB, sheen, frame, ridge, beds, mulch, drip, pipes, wires,
      wall: nearEnd ? poly([P(wx, 0, 0), P(wx, L, 0), P(wx, L, h), P(wx, 0, h)]) : '',
      rollBar: nearEnd ? line([P(wx, 0.02, h * 0.72), P(wx, L - 0.02, h * 0.72)]) : '',
      base: (nearEnd ? poly([P(wx, 0, 0), P(wx, L, 0), P(wx, L, 0.035), P(wx, 0, 0.035)]) + ' ' : '') + poly([P(x0, nearY, 0), P(x0 + W, nearY, 0), P(x0 + W, nearY, 0.035), P(x0, nearY, 0.035)]),
      vent: { a: [vx, L * 0.22, h + R], b: [vx, L * 0.78, h + R], c: [vx + vw, L * 0.78, h + R * prof(vw / W + (vx - x0))], d: [vx + vw, L * 0.22, h + R * prof(vw / W + (vx - x0))] },
      rows, ox: base[0], oy: base[1], x0,
    });
  }
  const m = 0.55, ap = 0.16, gz = -0.12;
  const ground = {
    top: poly([P(-m, -m, 0), P(X + m, -m, 0), P(X + m, L + m, 0), P(-m, L + m, 0)]),
    apron: poly([P(-ap, -ap, 0), P(X + ap, -ap, 0), P(X + ap, L + ap, 0), P(-ap, L + ap, 0)]),
    path: (() => { const dx = bays[shape.single ? 0 : Math.floor(N / 2)].x0 + 0.5; return poly([P(dx - 0.14, L + ap, 0), P(dx + 0.14, L + ap, 0), P(dx + 0.18, L + m, 0), P(dx - 0.18, L + m, 0)]); })(),
    front: (() => { const y = nearY === L ? L + m : -m; return poly([P(-m, y, 0), P(X + m, y, 0), P(X + m, y, gz), P(-m, y, gz)]); })(),
    right: (() => { const x = nearX === X ? X + m : -m; return poly([P(x, -m, 0), P(x, L + m, 0), P(x, L + m, gz), P(x, -m, gz)]); })(),
    shadow: poly([P(X, 0, 0), P(X + 0.32, 0.1, 0), P(X + 0.32, L + 0.12, 0), P(X, L, 0)]),
  };
  const box = (x: number, y: number, z: number, w: number, d: number, hh: number) => ({
    top: poly([P(x, y, z + hh), P(x + w, y, z + hh), P(x + w, y + d, z + hh), P(x, y + d, z + hh)]),
    front: poly([P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + hh), P(x, y + d, z + hh)]),
    side: poly([P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + hh), P(x + w, y, z + hh)]),
  });
  const sx = Math.min(X - 0.5, (bays[Math.floor(N / 2)]?.x0 ?? 0) + 0.5);
  const dx0 = bays[shape.single ? 0 : Math.floor(N / 2)].x0 + 0.5;
  return {
    P, k, X, L, h, R, z0, crop: cr, shape, bays, ground, box,
    /** 먼 동부터 그리는 순서 */
    bayOrder: bays.map((bb, i) => ({ i, d: P(bb.x0 + 0.5, L / 2, 0)[1] })).sort((a, b) => a.d - b.d).map((o) => o.i),
    /** 출입문(y = L)이 보는 쪽에 있음 — 아니면 뒤쪽에 그림 */
    doorNear: nearY === L,
    /** 바깥 기계가 온실보다 앞에 있음 — 아니면 온실보다 먼저(뒤에) 그림 */
    heaterNear: P(X + 0.26, L - 0.3, 0)[1] > P(X / 2, L / 2, 0)[1],
    nutriNear: P(X + 0.25, 0.32, 0)[1] > P(X / 2, L / 2, 0)[1],
    /** 유동팬: 동마다 처마 아래 두 대 (그림 좌표 가운데) */
    fans: bays.flatMap((bb) => [P(bb.x0 + 0.5, L * 0.3, h - 0.07), P(bb.x0 + 0.5, L * 0.72, h - 0.07)]),
    /** 출입문 가운데 (확대해 들어갈 곳) */
    door: P(dx0, L, 0.16),
    curtain: poly([P(0, 0, h), P(X, 0, h), P(X, L, h), P(0, L, h)]),
    curtainOpen: bays.map((bb) => line([P(bb.x0 + 0.02, 0.02, h - 0.005), P(bb.x0 + 0.02, L - 0.02, h - 0.005)]) + ' ' + line([P(bb.x0 + W - 0.02, 0.02, h - 0.005), P(bb.x0 + W - 0.02, L - 0.02, h - 0.005)])).join(' '),
    shadeNet: poly([P(0, 0, h - 0.03), P(X, 0, h - 0.03), P(X, L, h - 0.03), P(0, L, h - 0.03)]),
    sensor: { box: box(sx - 0.04, L * 0.5 - 0.04, 0.3, 0.08, 0.08, 0.07), wire: line([P(sx, L * 0.5, 0.37), P(sx, L * 0.5, h)]), ring: P(sx, L * 0.5, 0.33) },
    heater: { ...box(X + 0.14, L - 0.5, 0, 0.24, 0.38, 0.3), fan: P(X + 0.38, L - 0.31, 0.15), lamp: P(X + 0.38, L - 0.16, 0.26), tag: P(X + 0.26, L - 0.31, 0.42), pipe: line([P(X + 0.14, L - 0.3, 0.2), P(X, L - 0.3, 0.2)]) },
    nutri: { ...box(X + 0.14, 0.16, 0, 0.22, 0.32, 0.26), lamp: P(X + 0.36, 0.26, 0.2) },
    co2: { ...box(0.1, L - 0.34, 0, 0.13, 0.13, 0.32), out: P(0.165, L - 0.275, 0.34), tag: P(0.165, L - 0.275, 0.52) },
    stemW: k * 0.03,
  };
}

export type HouseGeo = ReturnType<typeof houseGeo>;

/** 화방 하나 (아래부터): 색·크기(k 배수). null이면 안 그림 */
export type TrussDot = { color: string; r: number; flower?: boolean };

/**
 * 작물 줄기·잎·열매 길. 앞쪽(그림 아래쪽) 포기가 뒤를 가리도록 깊이 순서로 이음 — 잎·열매가 색별 길 하나라
 * 완전한 가림은 아니지만, 포기마다 줄기→잎→열매 순서를 지키는 대신 색별 묶음으로 그려 빠르게 함.
 * @param prog 0~1 생육 (키)
 * @param trusses 아래 화방부터
 * @param opts.stripped 아래 잎 따낸 모습 (생육 후반)
 */
export function plantPaths(g: HouseGeo, prog: number, trusses: TrussDot[], opts: { bugs?: boolean; sick?: number; bay?: number; detail?: boolean } = {}) {
  const { P, k, crop: cr, z0, h } = g;
  const top = cr.low ? cr.h : Math.min(h - 0.03, cr.h * (0.25 + 0.75 * Math.max(0, Math.min(1, prog))));
  let stems = '', strings = '', leafA = '', leafB = '', leafSick = '', flowers = '', bugs = '', shine = '', calyx = '', veins = '';
  const fruits: Record<string, string> = {};
  const rx0 = k * (cr.low ? 0.06 : 0.042), ry0 = k * (cr.low ? 0.026 : 0.02);
  const all: { rx: number; y: number }[] = [];
  g.bays.forEach((bb, i) => { if (opts.bay === undefined || opts.bay === i) bb.rows.forEach((r) => r.ys.forEach((y) => all.push({ rx: r.rx, y }))); });
  all.sort((p, q) => P(p.rx, p.y, 0)[1] - P(q.rx, q.y, 0)[1]);
  const stripTo = !cr.low && prog > 0.55 ? Math.min(0.12, (prog - 0.55) * 0.3) : 0;
  const sickEvery = opts.sick && opts.sick > 0 ? Math.max(2, Math.round(1 / Math.min(0.5, opts.sick))) : 0;
  all.forEach(({ rx, y }, n) => {
    const hash = Math.abs(Math.sin(n * 12.9898 + rx * 78.233) * 43758.5453) % 1;
    const tp = top * (0.92 + 0.08 * hash);
    if (cr.low) {
      // 딸기: 높은 걸이 위 포기 — 잎 뭉치 + 늘어진 열매
      const c = P(rx, y, z0 + 0.03);
      leafA += oval([c[0] - rx0 * 0.5, c[1] - ry0], rx0, ry0) + ' ';
      leafB += oval([c[0] + rx0 * 0.5, c[1] - ry0 * 1.4], rx0 * 0.9, ry0) + ' ';
      if (n % 2 === 0) { const fp = P(rx + 0.05, y, z0 - 0.03); fruits[cr.fruit] = (fruits[cr.fruit] ?? '') + circ(fp, k * cr.r) + ' '; }
      return;
    }
    const base = P(rx, y, z0), tip = P(rx, y, z0 + tp);
    stems += `M${base[0].toFixed(1)} ${base[1].toFixed(1)} Q${(base[0] + k * 0.012 * (hash - 0.5)).toFixed(1)} ${((base[1] + tip[1]) / 2).toFixed(1)} ${tip[0].toFixed(1)} ${tip[1].toFixed(1)} `;
    const wire = P(rx, y, h - 0.02);
    strings += line([tip, wire]) + ' ';
    // 잎: 줄기 따라 좌우로 번갈아. 위로 갈수록 작게
    const step = opts.detail ? 0.034 : 0.045;
    let j = 0;
    for (let z = z0 + 0.03 + stripTo; z <= z0 + tp + 0.005; z += step, j++) {
      const s = 0.75 + 0.35 * (1 - (z - z0) / Math.max(0.05, tp));
      const p = P(rx, y, z);
      const side = j % 2 ? 1 : -1;
      let leaf: string;
      if (opts.detail) {
        // 가까이 볼 때: 끝이 뾰족한 겹잎(가운데 잎 + 작은 잎 둘)과 잎맥
        const L = rx0 * 3.1 * s, wd = ry0 * 1.35 * s, x0 = p[0] + side * k * 0.006, y0 = p[1];
        const droop = ry0 * 0.9 * s;
        const tipX = x0 + side * L, tipY = y0 + droop;
        leaf = `M${x0.toFixed(1)} ${y0.toFixed(1)} Q${(x0 + side * L * 0.5).toFixed(1)} ${(y0 - wd * 1.4).toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)} Q${(x0 + side * L * 0.45).toFixed(1)} ${(y0 + wd * 1.2).toFixed(1)} ${x0.toFixed(1)} ${y0.toFixed(1)} Z `;
        const lx = x0 + side * L * 0.45, ly = y0 + droop * 0.3;
        leaf += oval([lx, ly + wd * 0.9], L * 0.17, wd * 0.5) + ' ' + oval([lx + side * L * 0.15, ly - wd * 0.7], L * 0.15, wd * 0.45) + ' ' + oval([x0 + side * L * 0.2, y0 + wd * 0.6], L * 0.12, wd * 0.4) + ' ';
        veins += `M${x0.toFixed(1)} ${y0.toFixed(1)} Q${(x0 + side * L * 0.5).toFixed(1)} ${(y0 - wd * 0.2).toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)} `;
      } else {
        leaf = oval([p[0] + side * k * 0.032 * s, p[1] + ry0 * 0.3], rx0 * s, ry0 * s) + ' ';
      }
      if (sickEvery && z < z0 + tp * 0.45 && (n + j) % sickEvery === 0) leafSick += leaf;
      else if ((j + n) % 2) leafA += leaf; else leafB += leaf;
    }
    // 꼭대기 생장점
    leafB += oval([tip[0], tip[1] - ry0 * 0.4], rx0 * 0.7, ry0 * 0.8) + ' ';
    // 화방: 아래 화방부터 위로
    trusses.forEach((t, i) => {
      const z = z0 + 0.07 + i * Math.max(0.045, (tp - 0.1) / Math.max(3, trusses.length));
      if (z > z0 + tp - 0.02) return;
      const side = (i + n) % 2 ? 1 : -1;
      const c = P(rx + side * 0.035, y, z);
      if (t.flower) { flowers += circ(c, k * t.r) + ' ' + circ([c[0] + k * 0.018, c[1] + k * 0.006], k * t.r * 0.8) + ' '; return; }
      if (cr.long) { const e = P(rx + side * 0.035, y, z - 0.07); fruits[t.color] = (fruits[t.color] ?? '') + line([c, e]) + ' '; return; }
      const r = k * t.r;
      const balls: [Pt, number][] = [[c, r], [[c[0] + side * r * 1.5, c[1] + r * 0.6], r * 0.92]];
      if ((i + n) % 3) balls.push([[c[0] + side * r * 0.6, c[1] + r * 1.6], r * 0.85]);
      balls.forEach(([q, rr]) => {
        fruits[t.color] = (fruits[t.color] ?? '') + circ(q, rr) + ' ';
        if (opts.detail) {
          shine += circ([q[0] - rr * 0.38, q[1] - rr * 0.38], rr * 0.28) + ' ';
          calyx += oval([q[0], q[1] - rr * 0.92], rr * 0.42, rr * 0.16) + ' ';
        }
      });
      if (opts.detail) veins += line([c, P(rx, y, z + 0.02)]) + ' ';
    });
    if (opts.bugs && n % 3 === 0) {
      const bp = P(rx + 0.03, y, z0 + tp * 0.7);
      bugs += circ(bp, 1.3) + ' ' + circ([bp[0] + 3, bp[1] - 2], 1.1) + ' ';
    }
  });
  return { stems, strings, leafA, leafB, leafSick, flowers, fruits, bugs, shine, calyx, veins, stemW: k * (cr.low ? 0.02 : opts.detail ? 0.015 : 0.026) };
}

const doorCache = new Map<string, DoorSpot>();
/** 출입문 (그림 좌표): at = 문 가운데, sill = 문턱(발 닿는 곳), h = 문 높이, from = 문 앞 길 끝(걸어오기 시작하는 곳) */
export type DoorSpot = { at: Pt; sill: Pt; h: number; from: Pt };
/** 출입문 자리. 화면이 자주 다시 그려져도 한 번만 계산 */
export function doorOf(shape: HouseShape, box: FrameBox = BOX0): DoorSpot {
  const key = `${shape.bays}${shape.single}${shape.glass}${shape.hydro}${shape.big}|${box.vh.toFixed(0)}`;
  let d = doorCache.get(key);
  if (!d) {
    const g = houseGeo(shape, 'tomato', CAM0, box);
    const dx = g.bays[shape.single ? 0 : Math.floor(shape.bays / 2)].x0 + 0.5;
    d = { at: g.door, sill: g.P(dx, g.L + 0.02, 0), h: g.k * 0.32, from: g.P(dx, g.L + 0.62, 0) };
    doorCache.set(key, d);
  }
  return d;
}
