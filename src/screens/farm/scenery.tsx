/**
 * 온실 그림 둘레 풍경 (12-22 "스마트팜 화면 위아래 여백도 채워서 더 리얼하게 동적으로").
 * PC에서 그림 틀이 길어지면 위로 하늘, 아래로 들판이 더 보임 — 그 자리를 구름·새·먼 온실 단지·바람에 흔들리는 풀로 채움.
 * 움직임은 그림 시각(t, 시간 단위)을 따라감 (설정 화면은 시계가 흐르고, 재생 화면은 1시간씩).
 */
import { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { VB_W } from './house-geo';

const rnd = (n: number) => { const x = Math.sin(n * 9301 + 49297) * 233280; return x - Math.floor(x); };

/** 흘러가는 구름 + 낮에 나는 새 (하늘 그라데이션 바로 뒤에 그림) */
export function SkyExtras({ t, night, light }: { sky?: string; t: number; night: boolean; light: boolean }) {
  const cloudC = night ? (light ? '#3A4652' : '#1A2622') : light ? '#FFFFFF' : '#3C4D42';
  const clouds = [0, 1, 2, 3, 4, 5].map((i) => {
    const sp = 6 + rnd(i) * 8, w = 34 + rnd(i + 9) * 40;
    const x = ((rnd(i + 3) * (VB_W + 160) + t * sp) % (VB_W + 160)) - 80;
    const y = -150 + rnd(i + 5) * 200;
    return { x, y, w, o: (night ? 0.35 : light ? 0.85 : 0.5) * (0.6 + rnd(i + 7) * 0.4) };
  });
  const birds = night ? [] : [0, 1, 2].map((i) => {
    const x = ((t * 40 + i * 37 + rnd(i) * 90) % (VB_W + 80)) - 40;
    const y = -40 + rnd(i + 2) * 60 + Math.sin(t * 3 + i) * 4;
    const f = Math.sin(t * 40 + i * 2) * 2.2;
    return `M${(x - 4).toFixed(1)} ${(y - f).toFixed(1)} Q${(x - 2).toFixed(1)} ${(y - 2).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)} Q${(x + 2).toFixed(1)} ${(y - 2).toFixed(1)} ${(x + 4).toFixed(1)} ${(y - f).toFixed(1)}`;
  });
  return (
    <G>
      {night ? Array.from({ length: 26 }, (_, i) => (
        <Circle key={`s${i}`} cx={rnd(i + 40) * VB_W} cy={-300 + rnd(i + 80) * 300} r={0.6 + rnd(i) * 0.8} fill="#DDE6F0" opacity={0.35 + 0.5 * Math.abs(Math.sin(t * 2 + i))} />
      )) : null}
      {clouds.map((c, i) => (
        <G key={`c${i}`} opacity={c.o}>
          <Ellipse cx={c.x} cy={c.y} rx={c.w * 0.5} ry={c.w * 0.16} fill={cloudC} />
          <Ellipse cx={c.x - c.w * 0.18} cy={c.y - c.w * 0.1} rx={c.w * 0.22} ry={c.w * 0.15} fill={cloudC} />
          <Ellipse cx={c.x + c.w * 0.12} cy={c.y - c.w * 0.14} rx={c.w * 0.26} ry={c.w * 0.18} fill={cloudC} />
        </G>
      ))}
      {birds.length ? <Path d={birds.join(' ')} fill="none" stroke={light ? '#4A5A50' : '#9DB0A0'} strokeWidth={0.8} strokeLinecap="round" /> : null}
    </G>
  );
}

/** 들판 아래쪽 채우기 + 먼 온실 단지 + 앞쪽 풀밭·농로 (들판 사각형 바로 뒤, 내 온실 땅보다 먼저 그림) */
export function FieldExtras({ t, light, night }: { t: number; light: boolean; night: boolean }) {
  const field = light ? '#B9D3A2' : '#132019';
  const field2 = light ? '#A8C78F' : '#0F1B14';
  const house = night ? (light ? 'rgba(210,225,230,0.35)' : 'rgba(150,175,165,0.18)') : light ? 'rgba(245,250,252,0.85)' : 'rgba(170,195,185,0.28)';
  const houseEdge = light ? 'rgba(120,140,135,0.6)' : 'rgba(140,165,150,0.35)';
  // 먼 온실 단지: 산 아래 들판 양옆에 아치 지붕 줄
  const far = [[8, 152, 5], [292, 150, 4]].map(([x0, y0, n], k) => {
    let d = '';
    for (let i = 0; i < n; i++) { const x = x0 + i * 18 + k * 2, w = 17, h = 5; d += `M${x} ${y0} L${x} ${y0 - h} Q${x + w / 2} ${y0 - h - 6} ${x + w} ${y0 - h} L${x + w} ${y0} Z `; }
    return d;
  }).join(' ');
  const glow = night ? [[30, 150], [68, 150], [310, 148], [350, 148]] : [];
  // 앞쪽 풀포기: 아래로 갈수록 크고 진하게, 바람에 흔들림
  const tufts: string[] = [];
  for (let i = 0; i < 70; i++) {
    const x = rnd(i + 200) * (VB_W + 20) - 10, y = 236 + rnd(i + 300) * 420;
    const s = 0.8 + (y - 236) / 140;
    const w = Math.sin(t * 2.4 + x * 0.05) * 2.2 * s;
    for (let b = -1; b <= 1; b++) tufts.push(`M${(x + b * 1.6 * s).toFixed(1)} ${y.toFixed(1)} Q${(x + b * 2.2 * s + w * 0.5).toFixed(1)} ${(y - 4 * s).toFixed(1)} ${(x + b * 2.8 * s + w).toFixed(1)} ${(y - (6 + rnd(i + b) * 4) * s).toFixed(1)}`);
  }
  return (
    <G>
      <Rect x={-20} y={239.5} width={VB_W + 40} height={900} fill={field} />
      {/* 밭 이랑 줄무늬 */}
      {Array.from({ length: 14 }, (_, i) => <Rect key={`r${i}`} x={-20} y={250 + i * 30} width={VB_W + 40} height={9 + i * 0.8} fill={field2} opacity={0.5} />)}
      <Path d={far} fill={house} stroke={houseEdge} strokeWidth={0.5} />
      {glow.map(([x, y], i) => <Circle key={`g${i}`} cx={x} cy={y - 3} r={5} fill="#F2C94C" opacity={0.18 + 0.06 * Math.sin(t * 3 + i)} />)}
      {/* 농로 */}
      <Path d={`M${VB_W * 0.5 - 6} 236 L${VB_W * 0.5 + 6} 236 L${VB_W * 0.62} 700 L${VB_W * 0.38} 700 Z`} fill={light ? '#D8D3C2' : '#232B23'} opacity={0.9} />
      <Path d={tufts.join(' ')} fill="none" stroke={light ? '#5E8F4A' : '#2C4A2E'} strokeWidth={0.9} strokeLinecap="round" />
    </G>
  );
}
