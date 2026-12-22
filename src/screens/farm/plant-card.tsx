/**
 * "내 토마토" 확대 그림 (담당: 최준원). 화방 4개의 상태와 키를 한 포기로 보여 줌.
 */
import { useEffect, useState } from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import { FontFamily } from '@/constants/theme';
import type { TrussView } from '@/sim/season';

import { P } from './ui';

const COL: Record<TrussView['state'], [string, string, number]> = {
  '아직': ['none', 'none', 0],
  '꽃눈': ['#B9C9B4', '#8FA88A', 2],
  '꽃 · 착과': ['#F2C94C', '#C9A030', 3.2],
  '초록 열매': ['#6FAE48', '#3E7B3A', 4.2],
  '익는 중': ['#E0573A', '#A03A20', 4.6],
  '수확': ['none', '#5C6C5E', 3.6],
};

export function PlantSvg({ trusses, prog, bugs, width = 122, height = 130 }: { trusses: TrussView[]; prog: number; bugs?: boolean; width?: number; height?: number }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  const cx = width * 0.43, base = height - 10;
  const top = base - (0.35 + 0.65 * prog) * (height - 22);
  const leaves = Array.from({ length: 5 }, (_, i) => ({ x: cx + (i % 2 ? 11 : -11), y: base - 6 - ((i + 0.6) * (base - top)) / 5.4, r: i % 2 ? -18 : 18 }));
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <Rect x={0} y={base} width={width} height={10} fill={P.soil} />
      <Path d={`M${cx} ${base} L${cx} ${top}`} stroke="#4E9A5C" strokeWidth={4.5} strokeLinecap="round" />
      {leaves.map((l, i) => (
        <Ellipse key={i} cx={l.x} cy={l.y} rx={13} ry={5} fill="#5FAE5A" transform={`rotate(${l.r} ${l.x} ${l.y})`} />
      ))}
      {trusses.map((t, i) => {
        const y = base - (0.2 + i * 0.21) * (base - top);
        const c = COL[t.state];
        if (!c[2] || y < top + 3) return null;
        const side = i % 2 ? -1 : 1;
        return (
          <G key={t.no}>
            <Path d={`M${cx} ${y} Q${cx + side * 8} ${y} ${cx + side * 13} ${y + 4}`} stroke="#4E9A5C" strokeWidth={1.6} fill="none" />
            {[0, 1, 2].map((q) => (
              <Circle key={q} cx={cx + side * (13 + q * 5)} cy={y + 6 + (q % 2) * 3} r={c[2]} fill={c[0]} stroke={c[1]} strokeWidth={0.8} />
            ))}
            <SvgText x={cx + side * 31} y={y + 9} fontSize={8} fill={P.mute} textAnchor={side > 0 ? 'start' : 'end'} fontFamily={FontFamily.regular}>{`${t.no}화방`}</SvgText>
          </G>
        );
      })}
      {bugs ? [[-4, 0.1], [5, 0.08], [-12, 0.22], [10, 0.28], [-8, 0.16]].map(([dx, f], i) => (
        <Circle key={i} cx={cx + dx} cy={top + f * (base - top)} r={2.2} fill="#B7D46A" stroke="#556B2F" strokeWidth={0.8} />
      )) : null}
      <Circle cx={cx} cy={top} r={3.4} fill="#7CC36E" />
    </Svg>
  );
}

/** 날짜(YYYY-MM-DD) → 일 수 */
const dayOf = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86400000;
const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t));
function mixHex(c1: string, c2: string, t: number) {
  const k = Math.max(0, Math.min(1, t));
  return '#' + [1, 3, 5].map((i) => Math.round(parseInt(c1.substr(i, 2), 16) * (1 - k) + parseInt(c2.substr(i, 2), 16) * k).toString(16).padStart(2, '0')).join('');
}

/**
 * 실시간으로 자라는 내 토마토 (12-22 "자라면서 변화가 실시간으로 동적으로").
 * 재생 시각(now, 시간 단위)에 맞춰 화방마다 꽃눈 → 꽃 → 열매가 커지고 → 초록에서 빨강으로 익고 → 수확되어 사라짐.
 * 줄기 끝은 다음 화방 쪽으로 조금씩 자라고, 잎은 늘 살랑거림. 활력이 낮거나 흙이 마르면 잎이 처지고 누레짐.
 * 화방이 많은 긴 작기는 실제 농가처럼 줄기를 내려(유인 내림) 위쪽 화방 5개만 보여 줌.
 * 날짜는 엔진 작기 달력(개화·수확일) 그대로, 크기·색 변화 모양은 그림용.
 */
export function LivePlant({ trusses, date, hour, vitality, water, bugs, width = 220, height = 260 }: {
  trusses: TrussView[]; date: string; hour: number; vitality: number; water: number; bugs?: boolean; width?: number; height?: number;
}) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  // 살랑거림: 화면이 멈춰 있어도 잎이 움직이게 자체 시계
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let id = 0;
    const t0 = Date.now();
    let last = 0;
    const loop = () => { const n = Date.now(); if (n - last > 40) { last = n; setTick((n - t0) / 1000); } id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);
  const now = dayOf(date) + hour / 24;
  const cx = width * 0.42, base = height - 16, gapY = Math.min(46, (height - 50) / 5.2);
  const sc = Math.min(1, width / 210); // 작은 판에서는 잎·열매를 줄임
  // 화방 진행 정도: 꽃눈이 보이는 때(개화 7일 전)부터
  const live = trusses.map((t) => ({ t, fl: dayOf(t.flowerDate), hv: t.harvestDate ? dayOf(t.harvestDate) : null })).filter((x) => now >= x.fl - 7);
  // 줄기 끝: 마지막 화방 위로 다음 화방(약 9일 뒤)을 향해 자람
  const next = trusses.find((t) => dayOf(t.flowerDate) - 7 > now);
  const tipGrow = next ? 1 - Math.max(0, Math.min(1, (dayOf(next.flowerDate) - 7 - now) / 9)) : 0.3;
  const show = live.slice(-5);
  const lowered = live.length - show.length; // 내려 감은 아래 화방 수
  const nodeY = (i: number) => base - 18 - i * gapY;
  const topY = nodeY(show.length - 1 + tipGrow * 0.9) - 10;
  const stress = Math.max(0, Math.min(1, (60 - vitality) / 50)) * 0.6 + (water < 30 ? 0.4 : water > 85 ? 0.15 : 0);
  const leafC = mixHex('#4E9A4A', '#B4A54A', stress);
  const leafC2 = mixHex('#69B45C', '#C9B95E', stress);
  const sway = (i: number) => Math.sin(tick * 1.6 + i * 0.9) * 4 + Math.sin(tick * 0.7 + i) * 2;
  const stemPts = Array.from({ length: 13 }, (_, j) => {
    const y = lerp(base, topY, j / 12);
    return [cx + Math.sin(tick * 1.1 + j * 0.5) * (j / 12) * 2.2, y] as const;
  });
  const stem = stemPts.map((p, j) => `${j ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const xAt = (y: number) => { const j = Math.max(0, Math.min(12, Math.round(((base - y) / Math.max(1, base - topY)) * 12))); return stemPts[j][0]; };
  // 겹잎 한 장: 줄기에서 비스듬히 뻗은 잎자루 + 작은 잎 3쌍 + 끝잎
  const leaf = (x: number, y: number, side: number, len: number, droop: number, k: number) => {
    const ang = (-25 + droop * 45 + sway(k)) * (Math.PI / 180);
    const dx = Math.cos(ang) * side, dy = Math.sin(ang);
    const ex = x + dx * len, ey = y + dy * len;
    const blades: string[] = [];
    for (let q = 1; q <= 3; q++) {
      const px = x + dx * len * (q / 3.6), py = y + dy * len * (q / 3.6);
      [-1, 1].forEach((s) => {
        const nx = -dy * s, ny = dx * s * side;
        const lx = px + nx * 7 + dx * 4, ly = py + ny * 7 + dy * 4 + droop * 3;
        blades.push(`M${px.toFixed(1)} ${py.toFixed(1)} Q${(px + nx * 7).toFixed(1)} ${(py + ny * 7 - 3).toFixed(1)} ${lx.toFixed(1)} ${ly.toFixed(1)} Q${(px + nx * 2 + dx * 4).toFixed(1)} ${(py + ny * 2 + dy * 4 + 2).toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)} Z`);
      });
    }
    const tip = `M${ex.toFixed(1)} ${ey.toFixed(1)} q${(dx * 9).toFixed(1)} ${(dy * 9 - 4).toFixed(1)} ${(dx * 13).toFixed(1)} ${(dy * 13 + droop * 4).toFixed(1)} q${(-dx * 6).toFixed(1)} ${(4).toFixed(1)} ${(-dx * 13).toFixed(1)} ${(-dy * 13 - droop * 4).toFixed(1)} Z`;
    return { rib: `M${x.toFixed(1)} ${y.toFixed(1)} L${ex.toFixed(1)} ${ey.toFixed(1)}`, blades: blades.join(' ') + ' ' + tip };
  };
  const leaves = show.flatMap((_, i) => {
    const y = nodeY(i) - gapY * 0.45, x = xAt(y);
    return [leaf(x, y, i % 2 ? 1 : -1, 26 * sc, stress, i), leaf(x, y + 4, i % 2 ? -1 : 1, 18 * sc, stress * 0.8, i + 7)];
  });
  // 줄기 끝 새순
  const tipLeaf = leaf(xAt(topY + 6), topY + 6, 1, 10 + tipGrow * 8, 0, 20);
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <Rect x={0} y={base} width={width} height={height - base} fill={P.soil} />
      <Rect x={cx - 14} y={base - 6} width={28} height={10} rx={2} fill={mixHex('#3A3022', '#6B5A3E', water / 100)} />
      {/* 유인 줄 */}
      <Path d={`M${cx + 1} 2 L${(cx + 1).toFixed(1)} ${base}`} stroke={P.mute} strokeWidth={0.6} opacity={0.6} />
      {lowered > 0 ? (
        <>
          <Path d={`M${cx} ${base} q-26 -2 -34 -10`} stroke="#4E8A4E" strokeWidth={4} fill="none" strokeLinecap="round" />
          <SvgText x={6} y={12} fontSize={9} fill={P.mute} fontFamily={FontFamily.regular}>{`아래 ${lowered}화방 수확 끝 · 줄기 내림`}</SvgText>
        </>
      ) : null}
      <Path d={stem} stroke="#3F8A4A" strokeWidth={5} strokeLinecap="round" fill="none" />
      {leaves.map((l, i) => (
        <G key={i}>
          <Path d={l.rib} stroke="#3F7A3A" strokeWidth={1.4} />
          <Path d={l.blades} fill={i % 2 ? leafC2 : leafC} stroke="rgba(0,0,0,0.12)" strokeWidth={0.4} />
        </G>
      ))}
      <Path d={tipLeaf.blades} fill="#8FD17A" />
      {show.map((x, i) => {
        const y = nodeY(i), side = (i + lowered) % 2 ? -1 : 1, sx = xAt(y);
        const sw = sway(i + 3) * 0.6;
        const ex = sx + side * 16 * sc + sw, ey = y + 6;
        const label = (
          <SvgText x={sx + side * 50 * sc} y={y + 12} fontSize={9.5} fill={P.mute} textAnchor={side > 0 ? 'start' : 'end'} fontFamily={FontFamily.regular}>{`${x.t.no}화방`}</SvgText>
        );
        if (x.hv !== null && now >= x.hv) {
          return (
            <G key={x.t.no} opacity={0.55}>
              <Path d={`M${sx} ${y} Q${sx + side * 8} ${y - 2} ${ex} ${ey}`} stroke="#6B7F5E" strokeWidth={1.6} fill="none" />
              {label}
            </G>
          );
        }
        const open = (now - (x.fl - 7)) / 7; // 0 꽃눈 → 1 꽃 핌
        const setT = (now - x.fl) / 7; // 착과
        const growEnd = x.hv !== null ? x.hv - 10 : x.fl + 50;
        const size = setT < 0 ? 0 : lerp(0.25, 1, (now - x.fl - 3) / Math.max(5, growEnd - x.fl - 3));
        const ripe = x.hv !== null ? (now - (x.hv - 10)) / 10 : 0;
        const fruitC = mixHex(mixHex('#7DBE4E', '#5E9E3A', size), '#E0412A', ripe);
        const n = 4;
        return (
          <G key={x.t.no}>
            <Path d={`M${sx} ${y} Q${sx + side * 8} ${y - 2} ${ex} ${ey}`} stroke="#3F8A4A" strokeWidth={1.8} fill="none" />
            {Array.from({ length: n }, (_, q) => {
              const fx = ex + side * (q * 9 + 2) * sc + sw * 0.4, fy = ey + 6 + (q % 2) * 5 + size * 3;
              if (setT < 0.4) {
                // 꽃눈 → 꽃 (노란 꽃잎 5장)
                const r = lerp(1.6, 4.2, open);
                const petal = open > 0.7 ? '#F2C94C' : mixHex('#B9C9B4', '#F2C94C', open);
                return (
                  <G key={q}>
                    {open > 0.6 ? [0, 72, 144, 216, 288].map((a) => <Circle key={a} cx={fx + Math.cos((a * Math.PI) / 180 + tick * 0.2) * r * 0.8} cy={fy + Math.sin((a * Math.PI) / 180 + tick * 0.2) * r * 0.8} r={r * 0.55} fill={petal} />) : null}
                    <Circle cx={fx} cy={fy} r={open > 0.6 ? r * 0.35 : r} fill={open > 0.6 ? '#D9A92A' : petal} />
                  </G>
                );
              }
              const r = (3 + size * 5.2 * (q === n - 1 ? 0.8 : 1)) * sc;
              const crackedHere = ripe > 0.3 && q < Math.round(x.t.cracked * n);
              return (
                <G key={q}>
                  <Circle cx={fx} cy={fy + r * 0.4} r={r} fill={fruitC} stroke="rgba(0,0,0,0.25)" strokeWidth={0.6} />
                  <Circle cx={fx - r * 0.35} cy={fy - r * 0.05} r={r * 0.28} fill="#FFFFFF" opacity={0.45} />
                  <Path d={`M${fx - 2.5} ${fy - r * 0.55} l2.5 1.5 l2.5 -1.5`} stroke="#2F6A2A" strokeWidth={1.2} fill="none" />
                  {crackedHere ? <Path d={`M${fx - r * 0.3} ${fy + r * 0.1} l${r * 0.25} ${r * 0.3} l${r * 0.2} ${-r * 0.25} l${r * 0.2} ${r * 0.3}`} stroke="#7A1F10" strokeWidth={0.9} fill="none" /> : null}
                </G>
              );
            })}
            {label}
          </G>
        );
      })}
      {bugs ? [[-6, 0.15], [7, 0.3], [-14, 0.45], [12, 0.55], [-8, 0.7]].map(([dx, f], i) => (
        <Circle key={i} cx={cx + dx + Math.sin(tick * 3 + i) * 1.5} cy={lerp(topY, base, f)} r={2.2} fill="#F4F4E8" stroke="#6B7A3A" strokeWidth={0.8} />
      )) : null}
    </Svg>
  );
}
