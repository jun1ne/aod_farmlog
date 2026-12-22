/**
 * 확대·이동되는 온실 그림 틀 (담당: 최준원, 12-22 사용자 요청 "기본은 멀리서 보는 3인칭, 확대해서 가까이·안쪽까지")
 * 12-22 "마우스로 잡고 돌리면 다른 시점으로": 한 손가락·마우스로 끌면 끄는 쪽으로 온실이 돎(좌우 한 바퀴, 위아래 내려다보는 정도)
 * 휴대폰: 한 손가락 끌기 = 돌리기 · 두 손가락 = 확대·이동 · 두 번 톡 = 확대/전체
 * PC: 끌기 = 돌리기 · 휠 = 확대 · Shift + 끌기나 오른쪽 버튼 끌기 = 이동 · 두 번 클릭. 구석 버튼(+ − 처음 모습)은 어디서나.
 * 그림은 viewBox만 바꿔 그리므로(SVG) 확대해도 깨지지 않음. 2배쯤부터 지붕·앞벽이 걷혀 안이 보이고(그림 쪽 zoom 값),
 * 끝까지 당기면 "안으로 들어가기" 버튼 → 출입문 쪽으로 빨려 들어가듯 확대한 뒤 onEnter (3D 온실, 웹만).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { CAM0, frameBox, TILT_MAX, TILT_MIN, VB_H, VB_W, wrapYaw, type Cam, type DoorSpot, type FrameBox } from './house-geo';
import { P, T } from './ui';

export type ZoomView = { s: number; x: number; y: number };
export const MAX_ZOOM = 4;
/** 그림 틀이 기본 비율(390×240)보다 길면 위·아래로 넓힌 칸 (house-geo frameBox, 온실도 같이 커짐) */
type Box = FrameBox;
const boxOf = (width: number, height: number): Box => frameBox(width, height);

/** 확대 s에서 보이는 칸이 그림 밖으로 나가지 않게 */
function clampView(v: ZoomView, b: Box, maxS = MAX_ZOOM): ZoomView {
  const s = Math.max(1, Math.min(maxS, v.s));
  const w = VB_W / s, h = b.vh / s;
  return { s, x: Math.max(0, Math.min(VB_W - w, v.x)), y: Math.max(b.y0, Math.min(b.y0 + b.vh - h, v.y)) };
}
/** 그림 좌표 (px, py)가 화면 비율 (fx, fy) 자리에 오도록 확대 s */
function aimAt(s: number, px: number, py: number, b: Box, fx = 0.5, fy = 0.5): ZoomView {
  return { s, x: px - (VB_W / s) * fx, y: py - (b.vh / s) * fy };
}
const viewBoxOf = (v: ZoomView, b: Box) => `${v.x.toFixed(2)} ${v.y.toFixed(2)} ${(VB_W / v.s).toFixed(2)} ${(b.vh / v.s).toFixed(2)}`;

type Touch = { x: number; y: number };
const pageTouches = (e: GestureResponderEvent): Touch[] => (e.nativeEvent.touches?.length ? e.nativeEvent.touches : [e.nativeEvent]).map((t) => ({ x: t.pageX, y: t.pageY }));

function Btn({ label, onPress, icon }: { label: string; onPress: () => void; icon: string }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 10, backgroundColor: P.overlay, borderWidth: 1, borderColor: P.border2, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={P.text} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        <Path d={icon} />
      </Svg>
    </Pressable>
  );
}

/**
 * @param render 지금 보기(viewBox 문자열·확대 배율)로 그림을 그림
 * @param door 출입문 자리(그림 좌표). 들어가기 애니메이션이 이쪽으로 빨려 들어감
 * @param onEnter 있으면 끝까지 확대했을 때 "안으로 들어가기" 버튼
 * @param children 그림 위에 얹는 것(배지 등). 확대와 상관없이 제자리
 */
export function ZoomArt({ width, height: frameH, render, door, onEnter, children, rounded }: {
  width: number;
  /** 틀 높이 (없으면 기본 비율). 기본보다 길면 하늘·들판이 더 보임 */
  height?: number;
  render: (vb: string, zoom: number, cam: Cam) => ReactNode;
  door?: DoorSpot;
  onEnter?: () => void;
  children?: ReactNode;
  rounded?: boolean;
}) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  const height = frameH ?? (width * VB_H) / VB_W;
  const B = boxOf(width, height);
  const FULL: ZoomView = { s: 1, x: 0, y: B.y0 };
  const [view, setView] = useState<ZoomView>(FULL);
  const [hint, setHint] = useState(true);
  // 손가락 처리 중엔 화면보다 먼저 바뀐 값이 필요해 같이 들고 다님 (바꿀 땐 apply로 둘 다)
  const viewRef = useRef(FULL);
  // 틀 크기가 바뀌면(창 크기) 전체 보기로
  const boxKey = `${Math.round(width)}x${Math.round(height)}`;
  const lastBox = useRef(boxKey);
  useEffect(() => { if (lastBox.current !== boxKey) { lastBox.current = boxKey; viewRef.current = { s: 1, x: 0, y: boxOf(width, height).y0 }; setView(viewRef.current); } }, [boxKey, width, height]);
  const apply = (v: ZoomView) => { viewRef.current = v; setView(v); };
  const [cam, setCam] = useState<Cam>(CAM0);
  const camRef = useRef(CAM0);
  const applyCam = (c: Cam) => {
    const n = { yaw: wrapYaw(c.yaw), tilt: Math.max(TILT_MIN, Math.min(TILT_MAX, c.tilt)) };
    camRef.current = n;
    setCam(n);
  };
  /** PC에서 Shift·오른쪽 버튼으로 누르면 돌리지 않고 이동 */
  const panKey = useRef(false);
  const anim = useRef<number | null>(null);
  const boxRef = useRef<unknown>(null);
  const start = useRef<{ v: ZoomView; c: Cam; t: Touch[]; moved: boolean; at: number; pan: boolean } | null>(null);
  const lastTap = useRef(0);
  /** 그림 틀의 화면 위치 (손가락 page 좌표 → 틀 안 좌표). 누를 때마다 다시 잼 */
  const origin = useRef({ x: 0, y: 0 });
  const measure = () => {
    const el = boxRef.current as { getBoundingClientRect?: () => DOMRect; measureInWindow?: (cb: (x: number, y: number) => void) => void } | null;
    if (el?.getBoundingClientRect) { const r = el.getBoundingClientRect(); origin.current = { x: r.left + (globalThis.scrollX ?? 0), y: r.top + (globalThis.scrollY ?? 0) }; }
    else el?.measureInWindow?.((x, y) => { origin.current = { x, y }; });
  };
  const localOf = (t: Touch[]) => t.map((p) => ({ x: p.x - origin.current.x, y: p.y - origin.current.y }));

  useEffect(() => { const id = setTimeout(() => setHint(false), 4000); return () => clearTimeout(id); }, []);

  const stopAnim = () => { if (anim.current !== null) cancelAnimationFrame(anim.current); anim.current = null; };
  /** 부드럽게 옮김 (0.35초, 끝에서 천천히) */
  const animateTo = (target: ZoomView, ms = 350, done?: () => void, maxS = MAX_ZOOM, camTo?: Cam) => {
    stopAnim();
    const from = viewRef.current, c0 = camRef.current, t0 = Date.now();
    const to = clampView(target, B, maxS);
    const step = () => {
      const p = Math.min(1, (Date.now() - t0) / ms), e = 1 - Math.pow(1 - p, 3);
      // 확대는 곱으로 섞어야 자연스러움
      const s = from.s * Math.pow(to.s / from.s, e);
      apply(clampView({ s, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e }, B, maxS));
      if (camTo) applyCam({ yaw: c0.yaw + wrapYaw(camTo.yaw - c0.yaw) * e, tilt: c0.tilt + (camTo.tilt - c0.tilt) * e });
      if (p < 1) anim.current = requestAnimationFrame(step); else { anim.current = null; done?.(); }
    };
    anim.current = requestAnimationFrame(step);
  };
  useEffect(() => stopAnim, []);

  /** 화면 위치 (fx, fy 비율)를 중심으로 배율 k만큼 */
  const zoomAround = (k: number, fx: number, fy: number, smooth = true) => {
    const v = viewRef.current;
    const px = v.x + (VB_W / v.s) * fx, py = v.y + (B.vh / v.s) * fy;
    const next = aimAt(v.s * k, px, py, B, fx, fy);
    if (smooth) animateTo(next); else apply(clampView(next, B));
  };

  // PC 휠 · 휴대폰 브라우저가 화면 전체를 확대하지 않게
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = boxRef.current as unknown as HTMLElement | null;
    if (!el || !el.addEventListener) return;
    el.style.touchAction = 'none';
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      stopAnim();
      const r = el.getBoundingClientRect();
      zoomAround(Math.exp(-e.deltaY * 0.0015), (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, false);
      setHint(false);
    };
    const onDown = (e: PointerEvent | MouseEvent) => { panKey.current = e.shiftKey || e.button === 2; };
    const noMenu = (e: Event) => e.preventDefault();
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('pointerdown', onDown, true);
    el.addEventListener('mousedown', onDown, true);
    el.addEventListener('contextmenu', noMenu);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('pointerdown', onDown, true);
      el.removeEventListener('mousedown', onDown, true);
      el.removeEventListener('contextmenu', noMenu);
    };
  });

  const handlers = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => {
        stopAnim();
        measure();
        const shift = !!(e.nativeEvent as unknown as { shiftKey?: boolean }).shiftKey;
        start.current = { v: viewRef.current, c: camRef.current, t: pageTouches(e), moved: false, at: Date.now(), pan: panKey.current || shift };
        panKey.current = false;
      },
    onResponderMove: (e: GestureResponderEvent) => {
        const st = start.current;
        if (!st) return;
        const W = width, H = height;
        const now = pageTouches(e);
        if (now.length >= 2 && st.t.length < 2) { start.current = { ...st, v: viewRef.current, c: camRef.current, t: now }; return; }
        if (now.length < 2 && st.t.length >= 2) { start.current = { ...st, v: viewRef.current, c: camRef.current, t: now }; return; }
        if (now.length >= 2) {
          const d = (a: Touch[]) => Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
          const m = (a: Touch[]) => ({ x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 });
          const k = d(now) / Math.max(1, d(st.t));
          const m0 = m(st.t), m1 = m(now);
          // 시작 때 두 손가락 가운데 있던 그림 점을 지금 가운데로 (확대 + 이동 함께)
          const local = localOf(now);
          const fx1 = local.length >= 2 ? (local[0].x + local[1].x) / 2 / W : 0.5;
          const fy1 = local.length >= 2 ? (local[0].y + local[1].y) / 2 / H : 0.5;
          const fx0 = fx1 - (m1.x - m0.x) / W, fy0 = fy1 - (m1.y - m0.y) / H;
          const px = st.v.x + (VB_W / st.v.s) * fx0, py = st.v.y + (B.vh / st.v.s) * fy0;
          apply(clampView(aimAt(st.v.s * k, px, py, B, fx1, fy1), B));
          st.moved = true;
          setHint(false);
          return;
        }
        const dx = now[0].x - st.t[0].x, dy = now[0].y - st.t[0].y;
        if (Math.abs(dx) + Math.abs(dy) > 4) st.moved = true;
        if (!st.moved) return;
        setHint(false);
        if (st.pan) {
          if (st.v.s <= 1.001) return;
          apply(clampView({ s: st.v.s, x: st.v.x - (dx / W) * (VB_W / st.v.s), y: st.v.y - (dy / H) * (B.vh / st.v.s) }, B));
          return;
        }
        // 끌어서 돌리기: 잡고 끄는 쪽으로 온실이 돎(왼쪽으로 끌면 앞면이 왼쪽으로), 아래로 끌면 더 위에서 내려다봄. 한 바퀴 다 돎
        applyCam({ yaw: st.c.yaw - (dx / W) * 180, tilt: st.c.tilt + (dy / H) * 1.4 });
      },
    onResponderRelease: (e: GestureResponderEvent) => {
        const st = start.current;
        start.current = null;
        if (!st || st.moved || Date.now() - st.at > 300) return;
        // 두 번 톡: 확대 ↔ 전체
        const now = Date.now();
        if (now - lastTap.current < 320) {
          lastTap.current = 0;
          const W = width, H = height;
          const [t] = localOf(pageTouches(e).length ? pageTouches(e) : [{ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }]);
          const v = viewRef.current;
          if (v.s > 1.5) animateTo(FULL, 350, undefined, MAX_ZOOM, CAM0);
          else { const fx = t.x / W, fy = t.y / H; animateTo(aimAt(2.5, v.x + (VB_W / v.s) * fx, v.y + (B.vh / v.s) * fy, B)); }
          setHint(false);
        } else lastTap.current = now;
    },
  };

  const deep = view.s >= MAX_ZOOM * 0.85;
  // 터치 화면(휴대폰 브라우저)이면 휠 대신 두 손가락 안내
  const coarse = Platform.OS === 'web' && typeof globalThis.matchMedia === 'function' && globalThis.matchMedia('(pointer: coarse)').matches;
  const moved = Math.abs(cam.yaw) > 1 || Math.abs(cam.tilt - 1) > 0.03;
  // 들어가기 인트로 (12-22 "사람이 출입문으로 걸어가다가 화면으로 쏙 빨려 들어가듯"):
  // ① 정면으로 돌아오며 문 쪽으로 다가감 + 농부가 길을 따라 문까지 걸어감(1.6초) → ② 문 안으로 빨려 들어감(0.7초) → 3D 온실
  const [walk, setWalk] = useState<number | null>(null);
  const walkAnim = useRef<number | null>(null);
  useEffect(() => () => { if (walkAnim.current !== null) cancelAnimationFrame(walkAnim.current); }, []);
  const enter = () => {
    if (!onEnter || walk !== null) return;
    setHint(false);
    const d = door ?? { at: [VB_W / 2, VB_H * 0.7] as [number, number], sill: [VB_W / 2, VB_H * 0.78] as [number, number], h: 20, from: [VB_W / 2 - 30, VB_H * 0.95] as [number, number] };
    const WALK = 1600;
    animateTo(aimAt(2.4, (d.at[0] + d.from[0]) / 2, (d.at[1] + d.from[1]) / 2, B), WALK, undefined, 10, CAM0);
    const t0 = Date.now();
    const step = () => {
      const p = (Date.now() - t0) / WALK;
      setWalk(Math.min(p, 1.45));
      if (p < 1) { walkAnim.current = requestAnimationFrame(step); return; }
      if (p < 1.05) { walkAnim.current = requestAnimationFrame(step); return; }
      // 문 앞에 서면 쏙
      // 들어간 뒤 돌아오면(나가기) 다시 전체 모습이 보이게 되돌려 둠
      animateTo(aimAt(9, d.at[0], d.at[1], B), 700, () => { onEnter(); setTimeout(() => { setWalk(null); apply(FULL); }, 450); }, 10, CAM0);
      const t1 = Date.now();
      const suck = () => { const q = (Date.now() - t1) / 700; setWalk(1.05 + Math.min(1, q) * 0.4); if (q < 1) walkAnim.current = requestAnimationFrame(suck); };
      walkAnim.current = requestAnimationFrame(suck);
    };
    walkAnim.current = requestAnimationFrame(step);
  };
  // 걷는 농부 (그림 좌표에 같은 viewBox로 겹쳐 그림)
  const walker = (() => {
    if (walk === null || !door) return null;
    const p = Math.min(1, walk), e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    const x = door.from[0] + (door.sill[0] - door.from[0]) * e, y = door.from[1] + (door.sill[1] - door.from[1]) * e;
    const sh = walk > 1.05 ? Math.max(0, 1 - (walk - 1.05) / 0.35) : 1; // 빨려 들어가며 작아짐
    const H = door.h * 0.82 * sh, sw = Math.sin(walk * 22) * (p < 1 ? 1 : 0);
    const leg = (s: number) => `M${x} ${y - H * 0.42} L${x + s * sw * H * 0.13} ${y}`;
    return (
      <Svg pointerEvents="none" width={width} height={height} viewBox={viewBoxOf(view, B)} style={{ position: 'absolute', left: 0, top: 0 }}>
        <G opacity={sh}>
          <Ellipse cx={x} cy={y} rx={H * 0.18} ry={H * 0.06} fill="#000" opacity={0.18} />
          <Path d={`${leg(1)} ${leg(-1)}`} stroke="#3B4A5C" strokeWidth={H * 0.11} strokeLinecap="round" />
          <Rect x={x - H * 0.14} y={y - H * 0.78} width={H * 0.28} height={H * 0.4} rx={H * 0.06} fill="#4E8FCB" />
          <Path d={`M${x - H * 0.12} ${y - H * 0.7} L${x - H * 0.2 - sw * H * 0.08} ${y - H * 0.45} M${x + H * 0.12} ${y - H * 0.7} L${x + H * 0.2 + sw * H * 0.08} ${y - H * 0.45}`} stroke="#E8C4A0" strokeWidth={H * 0.07} strokeLinecap="round" />
          <Circle cx={x} cy={y - H * 0.88} r={H * 0.11} fill="#E8C4A0" />
          {/* 밀짚모자 */}
          <Path d={`M${x - H * 0.2} ${y - H * 0.93} Q${x} ${y - H * 0.98} ${x + H * 0.2} ${y - H * 0.93} Z M${x - H * 0.09} ${y - H * 0.95} Q${x} ${y - H * 1.1} ${x + H * 0.09} ${y - H * 0.95} Z`} fill="#E9C46A" stroke="#B8923A" strokeWidth={H * 0.015} />
        </G>
      </Svg>
    );
  })();
  const isIn = view.s > 4.2;

  return (
    <View style={{ width, height, overflow: 'hidden', borderRadius: rounded ? 16 : 0 }}>
      <View ref={boxRef as never} style={{ width, height }} {...handlers}>
        {render(viewBoxOf(view, B), view.s, cam)}
      </View>
      {walker}
      {children}
      {isIn ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: P.bg, opacity: Math.min(1, (view.s - 4.2) / 4) }} /> : null}
      <View style={{ position: 'absolute', left: 10, bottom: 10, flexDirection: 'row', gap: 6 }}>
        <Btn label="확대" icon="M12 5v14M5 12h14" onPress={() => { zoomAround(1.6, 0.5, 0.55); setHint(false); }} />
        <Btn label="축소" icon="M5 12h14" onPress={() => zoomAround(1 / 1.6, 0.5, 0.55)} />
        {view.s > 1.02 || moved ? <Btn label="처음 모습으로" icon="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" onPress={() => animateTo(FULL, 400, undefined, MAX_ZOOM, CAM0)} /> : null}
      </View>
      {hint && view.s <= 1.02 && !moved ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 12, alignItems: 'center' }}>
          <View style={{ backgroundColor: P.overlay, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, borderWidth: 1, borderColor: P.border2 }}>
            <T size={11.5} color={P.sub}>{Platform.OS === 'web' && !coarse ? '끌어서 돌려 보기 · 휠로 확대 · Shift+끌기 이동' : '끌어서 돌려 보기 · 두 손가락으로 확대·이동'}</T>
          </View>
        </View>
      ) : null}
      {onEnter && !isIn && walk === null ? (
        <View style={{ position: 'absolute', right: 10, bottom: 10 }}>
          <Pressable
            accessibilityRole="button"
            onPress={enter}
            style={({ pressed }) => ({ minHeight: deep ? 44 : 38, paddingHorizontal: deep ? 18 : 14, borderRadius: 999, backgroundColor: P.accent, justifyContent: 'center', opacity: pressed ? 0.85 : 1, borderWidth: deep ? 2 : 0, borderColor: P.onAccent })}>
            <T size={deep ? 14 : 12.5} w="bold" color={P.onAccent}>{deep ? '온실 안으로 들어가기  →' : '내 온실 들어가 보기'}</T>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
