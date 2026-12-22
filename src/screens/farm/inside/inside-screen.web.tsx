/**
 * "내 온실 들어가 보기" 웹 화면 (담당: 최준원) — 12-15 시안 H "미니어처 온실" 그대로 (구성·문구·색).
 * 3D 장면은 scene.js. three.js가 커서 이 화면에 들어올 때만 따로 받음(동적 import).
 * 시안에 없던 것: 나가기 버튼, 좁은 화면(휴대폰) 배치, 불러오는 중·3D를 못 여는 브라우저 안내, 주차·흙 수분 표시.
 * 12-21: 온실 모습·온습도는 지금 판의 값(src/sim/hand-work.ts), 제어기는 이번 주 설정값을 바꾸고, 한 일은 1주 재생 때 엔진에 들어감.
 */
import { Redirect, router } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from 'react';
import { useWindowDimensions } from 'react-native';

import { FontFamily } from '@/constants/theme';
import { SETPOINT_OPTIONS } from '@/sim/greenhouse';
import { insideClimate, insideView } from '@/sim/hand-work';
import { useFarm } from '@/sim/store';

import type { InsideScene, InsideTool } from './scene';

const C = { bg: '#F6DCC4', panel: 'rgba(255,248,238,.88)', text: '#4A3A2C', sub: '#7A6450', accent: '#E9785A', on: '#FFF8EE' };
const TOOLS: { id: InsideTool; name: string; what: string; key: string }[] = [
  { id: 'hand', name: '장갑', what: '구경·조작', key: '1' },
  { id: 'scissors', name: '가위', what: '곁순·잎', key: '2' },
  { id: 'basket', name: '바구니', what: '수확', key: '3' },
  { id: 'water', name: '호스', what: '물 주기', key: '4' },
];

const box: CSSProperties = { position: 'absolute', borderRadius: 14, background: C.panel, boxSizing: 'border-box' };
const button: CSSProperties = { border: 0, borderRadius: 14, cursor: 'pointer', fontFamily: FontFamily.bold };

export default function InsideScreen() {
  const f = useFarm();
  if (!f.ready) return <div style={{ position: 'absolute', inset: 0, background: C.bg }} />;
  // 판이 없거나 작기가 끝났으면 설정 화면이 안내함
  if (!f.started || f.finished) return <Redirect href="/setup" />;
  return <Inside />;
}

function Inside() {
  const f = useFarm();
  const { width } = useWindowDimensions();
  const narrow = width < 760;
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<InsideScene | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [tool, setTool] = useState<InsideTool>('hand');
  const [msg, setMsg] = useState('');
  const [msgNo, setMsgNo] = useState(0);
  const [autoWater, setAutoWater] = useState(false);
  const [sick, setSick] = useState(0);
  const [vr, setVr] = useState(false);

  const view = insideView(f.plan, f.core, f.weekIndex, f.setpoints);
  const open = useEffectEvent((create: typeof import('./scene').create, el: HTMLCanvasElement) =>
    create(el, {
      farm: view,
      set: f.setpoints,
      options: { ventDay: SETPOINT_OPTIONS.ventDay, waterPerDay: SETPOINT_OPTIONS.waterPerDay },
      work: f.work,
      climate: (set, night) => insideClimate(f.plan, f.core, f.weekIndex, set, night),
      onEvent: (e) => {
        if (e.type === 'ready') setSick(e.sickTotal);
        if (e.type === 'climate') setAutoWater(e.autoWater);
        if (e.type === 'tool') setTool(e.tool);
        if (e.type === 'set') f.setSetpoints(e.set);
        if (e.type === 'work') f.setWork(e.work);
        if (e.type === 'msg') { setMsg(e.text); setMsgNo((n) => n + 1); }
      },
    }));

  useEffect(() => {
    let gone = false;
    // 앞 화면의 3D 미리보기가 막 정리되는 중이면 처음 한 번은 실패할 수 있어 잠깐 뒤 한 번 더
    const tryOpen = (left: number) => import('./scene')
      .then(({ create }) => {
        if (gone || !canvas.current) return;
        scene.current = open(create, canvas.current);
        setState('ready');
      })
      .catch(() => { if (gone) return; if (left > 0) setTimeout(() => tryOpen(left - 1), 400); else setState('failed'); });
    tryOpen(2);
    const xr = (navigator as Navigator & { xr?: { isSessionSupported?: (m: string) => Promise<boolean> } }).xr;
    xr?.isSessionSupported?.('immersive-vr').then((ok) => { if (ok && !gone) setVr(true); }).catch(() => {});
    return () => {
      gone = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(''), 3200);
    return () => clearTimeout(id);
  }, [msg, msgNo]);

  const pick = (t: InsideTool) => { scene.current?.setTool(t); setTool(t); };
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/setup'));
  const work = f.work;
  // 지금 판의 작물 상태 한 줄: 주요 병해충(잎·포기·해충), 없으면 생육
  const harms = [
    ...view.leafHarm.slice(0, 2).map((h) => `${h.name} 잎 ${Math.round(h.pct)}%`),
    ...view.plantHarm.slice(0, 1).map((h) => `${h.name} 포기 ${h.pct < 1 ? h.pct.toFixed(1) : Math.round(h.pct)}%`),
    ...view.bugs.filter((b) => !view.leafHarm.slice(0, 2).some((h) => h.id === b.id)).slice(0, 1).map((b) => `${b.name} 늘어남`),
  ];
  const harmLine = `${view.trusses.length ? `열매 단 화방 ${view.trusses.length}개` : view.flowering ? '꽃 피는 중' : '뿌리 내리는 중'} · 활력 ${Math.round(view.vitality)}${harms.length ? ` · ${harms.join(' · ')}` : ' · 병해충 없음'}`;
  const watered = autoWater || work.water > 0;
  const edge = narrow ? 12 : 18;

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: C.bg, color: C.text, fontFamily: FontFamily.regular, wordBreak: 'keep-all' }}>
      <canvas ref={canvas} aria-label="내 스마트팜 안 1인칭 장면" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', outline: 'none', touchAction: 'none' }} />

      <div style={{ ...box, left: edge, top: edge, right: narrow ? 92 : undefined, maxWidth: 400, padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 3 }}>
        <span style={{ fontSize: 12, fontFamily: FontFamily.bold, color: C.accent }}>{`${f.weekIndex + 1}주차 · 미니어처 온실`}</span>
        <h1 style={{ margin: 0, fontSize: 18, fontFamily: FontFamily.bold }}>내 스마트팜 안으로</h1>
        <p style={{ margin: 0, fontSize: 12, lineHeight: '17px', color: C.sub }}>
          {narrow ? '' : '손바닥만 한 장난감 온실 속에 들어온 느낌. '}
          바닥을 누르면 그 자리로 옮겨 가고, 끌면 고개를 돌려요. 기둥에 달린 제어기 화면의 − + 를 직접 눌러 보세요.
        </p>
        <span style={{ fontSize: 12, color: C.text, fontFamily: FontFamily.medium }}>{harmLine}</span>
        <span style={{ fontSize: 11, color: C.sub }}>온도·습도는 이번 주 첫날 낮 1시·밤 3시 값이에요. 한 일은 1주 진행 때 반영돼요</span>
      </div>

      <div style={{ position: 'absolute', right: edge, top: edge, display: 'flex', gap: 8 }}>
        {vr ? (
          <button
            type="button"
            onClick={() => scene.current?.enterVR().catch(() => setMsg('이 브라우저에서는 VR을 열 수 없어요'))}
            style={{ ...button, height: 44, padding: '0 16px', background: C.accent, color: C.on, fontSize: 14 }}>
            VR 헤드셋으로 들어가기
          </button>
        ) : null}
        <button type="button" onClick={leave} style={{ ...button, height: 44, padding: '0 16px', background: C.panel, color: C.text, fontSize: 14 }}>나가기</button>
      </div>

      {msg ? (
        <div role="status" style={{ position: 'absolute', left: '50%', top: narrow ? 164 : 150, transform: 'translateX(-50%)', padding: '10px 18px', borderRadius: 999, background: C.panel, fontSize: 14, fontFamily: FontFamily.medium, whiteSpace: narrow ? 'normal' : 'nowrap', width: narrow ? 'max-content' : undefined, maxWidth: narrow ? 'calc(100% - 24px)' : undefined, boxSizing: 'border-box', textAlign: 'center', pointerEvents: 'none' }}>
          {msg}
        </div>
      ) : null}

      <div style={{ ...box, left: edge, bottom: narrow ? 88 : 18, padding: '10px 14px', display: 'flex', gap: 16, fontSize: 12, pointerEvents: 'none' }}>
        {[['수확', `${work.fruit}`], ['자른 곁순', `${work.shoot}`], ['병든 잎', `${work.leaf} / ${sick}`], ['흙 수분', watered ? `${view.soil} → ${view.soilAfter}` : `${view.soil}`]].map(([name, value]) => (
          <div key={name} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ color: C.sub }}>{name}</span>
            <b style={{ fontSize: 18, fontFamily: FontFamily.bold }}>{value}</b>
          </div>
        ))}
      </div>

      <div style={{ position: 'absolute', left: narrow ? 12 : '50%', right: narrow ? 12 : undefined, bottom: narrow ? 12 : 18, transform: narrow ? undefined : 'translateX(-50%)', display: 'flex', gap: 8 }}>
        {TOOLS.map((t) => {
          const on = tool === t.id;
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={on}
              onClick={() => pick(t.id)}
              style={{ ...button, width: narrow ? undefined : 84, flex: narrow ? 1 : undefined, height: 64, padding: 0, background: on ? C.accent : 'rgba(255,248,238,.9)', color: on ? C.on : C.text, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1 }}>
              <span style={{ fontSize: 15 }}>{t.name}</span>
              <span style={{ fontSize: 11, fontFamily: FontFamily.regular }}>{t.what}</span>
              {narrow ? null : <span style={{ fontSize: 10, opacity: 0.7, fontFamily: FontFamily.regular }}>{t.key}</span>}
            </button>
          );
        })}
      </div>

      {state !== 'ready' ? (
        <div role="status" style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', padding: '12px 20px', borderRadius: 14, background: C.panel, fontSize: 14, fontFamily: FontFamily.medium, textAlign: 'center' }}>
          {state === 'loading' ? '온실 문을 여는 중이에요' : '이 브라우저에서는 3D 온실을 열 수 없어요'}
        </div>
      ) : null}
    </div>
  );
}
