/**
 * "내 토마토" 확대 그림 (담당: 최준원). 화방 4개의 상태와 키를 한 포기로 보여 줌.
 */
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
