import { Fragment } from 'react';
import Svg, { Circle, Ellipse, Line, Path, Rect } from 'react-native-svg';

import { FarmColors } from '@/constants/theme';
import type { DexArt as DexArtKind, DexCard } from '@/data/dex-cards';
import type { RiskId } from '@/engine';

import { TomatoPlant } from './plant-art';

/**
 * 도감 카드 그림 (간단한 SVG). 카드 앞면 위쪽과 상세 보기에 같이 씀
 * color: 카드 색(진한 색), soft: 카드 바탕색
 */
export function DexArt({ kind, color, width = 120 }: { kind: DexArtKind; color: string; width?: number }) {
  const height = width * 0.75;
  return (
    <Svg width={width} height={height} viewBox="0 0 120 90">
      {ART[kind](color)}
    </Svg>
  );
}

/**
 * 카드 그림: 병해충 카드(pest 있음)는 작물 그림에 그 증상을 위험 단계로 그리고, 나머지는 DexArt
 * 작물 그림은 세로가 길어서(1:1.4) 카드 그림 칸 높이에 맞춤
 */
export function CardArt({ card, color, width = 120 }: { card: DexCard; color: string; width?: number }) {
  if (card.pest) {
    // 증상이 그려지는 자리를 4:3으로 확대 (작물 그림 좌표, 열매 키우는 단계 기준)
    const y = PEST_FOCUS_Y[card.pest] ?? 58;
    return (
      <TomatoPlant
        progress={0.55}
        vitality={70}
        leafPct={8}
        symptoms={[{ id: card.pest, danger: true }]}
        frame={{ width, height: width * 0.75, viewBox: `10 ${y} 80 60` }}
      />
    );
  }
  return <DexArt kind={card.art} color={color} width={width} />;
}

/** 카드 그림에서 확대할 영역의 위쪽 y (없으면 아래 잎·열매 쪽 58) */
const PEST_FOCUS_Y: Partial<Record<RiskId, number>> = {
  // 해충은 위쪽 잎, 황화잎말림바이러스는 꼭대기 새 잎
  thrips: 16,
  whitefly: 16,
  spiderMite: 16,
  aphid: 16,
  tylcv: 2,
  // 줄기 증상(궤양병·균핵병)은 가운데, 시드는 병·뿌리역병은 밑동까지
  canker: 36,
  whiteMold: 36,
  bacterialWilt: 50,
  rootRot: 66,
};

/** 분무기 (병해충 방제 카드 그림) */
function Sprayer({ color }: { color: string }) {
  return (
    <>
      <Rect x="12" y="40" width="26" height="40" rx="6" fill="#FFFFFF" stroke={color} strokeWidth="3" />
      <Rect x="18" y="30" width="14" height="10" rx="2" fill={color} />
      <Path d="M32 32 L46 26" stroke={color} strokeWidth="4" strokeLinecap="round" />
      <Path d="M22 34 Q14 40 18 48" stroke={color} strokeWidth="3" fill="none" strokeLinecap="round" />
      {[
        [54, 22],
        [60, 30],
        [56, 38],
        [66, 22],
        [68, 36],
      ].map(([x, y], i) => (
        <Circle key={i} cx={x} cy={y} r="2.2" fill={color} opacity={0.5} />
      ))}
    </>
  );
}

const leaf = FarmColors.leaf;
const stem = FarmColors.stem;
const soil = FarmColors.soil;

/** 작은 온실 틀 (환기·커튼 그림에 같이 씀) */
function House({ color }: { color: string }) {
  return (
    <>
      <Path d="M18 80 L18 42 L60 18 L102 42 L102 80 Z" fill="#FFFFFF" stroke={color} strokeWidth="3" strokeLinejoin="round" />
      <Line x1="10" y1="80" x2="110" y2="80" stroke={soil} strokeWidth="3" strokeLinecap="round" />
    </>
  );
}

function Seedling({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  const s = scale;
  return (
    <>
      <Line x1={x} y1={y} x2={x} y2={y - 22 * s} stroke={stem} strokeWidth={3 * s} strokeLinecap="round" />
      <Ellipse cx={x - 8 * s} cy={y - 18 * s} rx={8 * s} ry={4 * s} fill={leaf} transform={`rotate(-25 ${x - 8 * s} ${y - 18 * s})`} />
      <Ellipse cx={x + 8 * s} cy={y - 24 * s} rx={8 * s} ry={4 * s} fill={leaf} transform={`rotate(25 ${x + 8 * s} ${y - 24 * s})`} />
    </>
  );
}

const ART: Record<DexArtKind, (c: string) => React.ReactNode> = {
  // 저온 생육 정지: 축 처진 모종 + 눈송이 + 낮은 온도계
  coldStop: (c) => (
    <>
      <Line x1="20" y1="80" x2="100" y2="80" stroke={soil} strokeWidth="3" strokeLinecap="round" />
      <Line x1="50" y1="80" x2="50" y2="58" stroke={stem} strokeWidth="3" strokeLinecap="round" />
      <Ellipse cx="42" cy="62" rx="8" ry="3.5" fill={leaf} transform="rotate(35 42 62)" />
      <Ellipse cx="58" cy="62" rx="8" ry="3.5" fill={leaf} transform="rotate(-35 58 62)" />
      {[0, 60, 120].map((deg) => {
        const a = (deg * Math.PI) / 180;
        return (
          <Line key={deg} x1={30 - Math.cos(a) * 10} y1={24 - Math.sin(a) * 10} x2={30 + Math.cos(a) * 10} y2={24 + Math.sin(a) * 10} stroke={c} strokeWidth="3" strokeLinecap="round" />
        );
      })}
      <Rect x="86" y="18" width="10" height="48" rx="5" fill="#FFFFFF" stroke={c} strokeWidth="3" />
      <Circle cx="91" cy="70" r="8" fill={c} />
      <Rect x="89" y="52" width="4" height="14" fill={c} />
    </>
  ),
  // 고온 착과 불량: 강한 해 + 떨어지는 꽃
  heatFlower: (c) => (
    <>
      <Circle cx="34" cy="30" r="12" fill={c} />
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i * Math.PI) / 4;
        return <Line key={i} x1={34 + Math.cos(a) * 17} y1={30 + Math.sin(a) * 17} x2={34 + Math.cos(a) * 23} y2={30 + Math.sin(a) * 23} stroke={c} strokeWidth="3" strokeLinecap="round" />;
      })}
      <Path d="M84 14 Q80 30 86 44" stroke={stem} strokeWidth="3" fill="none" strokeLinecap="round" />
      <Circle cx="86" cy="48" r="5" fill={FarmColors.tomatoOrange} />
      {[0, 72, 144, 216, 288].map((deg) => {
        const a = (deg * Math.PI) / 180;
        return <Circle key={deg} cx={78 + Math.cos(a) * 5} cy={72 + Math.sin(a) * 5} r="3.5" fill="#F2C94C" />;
      })}
      <Path d="M86 54 Q82 62 80 64" stroke="#C9B98A" strokeWidth="2" strokeDasharray="3 3" fill="none" />
      <Line x1="20" y1="82" x2="100" y2="82" stroke={soil} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  // 잿빛곰팡이병: 잎에 잿빛 반점
  mold: (c) => (
    <>
      <Path d="M20 70 C30 20 80 10 102 18 C96 50 70 80 20 70 Z" fill={leaf} />
      <Path d="M22 68 C45 50 70 32 100 20" stroke={stem} strokeWidth="2.5" fill="none" />
      <Circle cx="52" cy="46" r="8" fill="#9A9A92" />
      <Circle cx="70" cy="34" r="6" fill="#B3B3AA" />
      <Circle cx="44" cy="60" r="5" fill="#B3B3AA" />
      <Circle cx="78" cy="50" r="4" fill="#9A9A92" />
      {[
        [96, 62],
        [104, 72],
        [88, 76],
      ].map(([x, y]) => (
        <Circle key={`${x}-${y}`} cx={x} cy={y} r="2.5" fill={c} />
      ))}
    </>
  ),
  // 여름 환기의 한계: 창 열린 온실 + 해 + 더운 바람
  vent: (c) => (
    <>
      <House color={FarmColors.frame} />
      <Path d="M60 18 L78 28 L72 8 Z" fill={FarmColors.glass} stroke={FarmColors.frame} strokeWidth="2.5" strokeLinejoin="round" />
      <Circle cx="100" cy="14" r="8" fill={c} />
      <Path d="M30 60 q6 -6 12 0 t12 0" stroke={c} strokeWidth="3" fill="none" strokeLinecap="round" />
      <Path d="M56 70 q6 -6 12 0 t12 0" stroke={c} strokeWidth="3" fill="none" strokeLinecap="round" />
      <Seedling x={88} y={80} scale={0.7} />
    </>
  ),
  // 포그 냉방: 위 배관에서 고운 물방울
  fog: (c) => (
    <>
      <Line x1="12" y1="14" x2="108" y2="14" stroke={FarmColors.frame} strokeWidth="4" strokeLinecap="round" />
      {[28, 60, 92].map((x) => (
        <Rect key={x} x={x - 3} y="14" width="6" height="7" fill={FarmColors.frame} />
      ))}
      {[28, 60, 92].flatMap((x) =>
        [
          [-8, 32],
          [0, 30],
          [8, 32],
          [-4, 42],
          [4, 42],
          [-10, 48],
          [10, 48],
          [0, 52],
        ].map(([dx, y]) => <Circle key={`${x}-${dx}-${y}`} cx={x + dx} cy={y} r="2.2" fill={c} opacity={0.75} />),
      )}
      <Seedling x={44} y={82} scale={0.8} />
      <Seedling x={78} y={82} scale={0.8} />
      <Line x1="12" y1="82" x2="108" y2="82" stroke={soil} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  // 보온 커튼: 밤(달) + 온실 안 커튼
  curtain: (c) => (
    <>
      <House color={FarmColors.frame} />
      <Path d="M24 44 Q34 52 30 78 L24 78 Z" fill={c} opacity={0.85} />
      <Path d="M96 44 Q86 52 90 78 L96 78 Z" fill={c} opacity={0.85} />
      <Path d="M24 44 L60 24 L96 44" stroke={c} strokeWidth="4" fill="none" strokeLinejoin="round" />
      <Path d="M100 8 A8 8 0 1 0 110 20 A6 6 0 1 1 100 8 Z" fill="#F2C94C" />
      <Seedling x={60} y={80} scale={0.8} />
    </>
  ),
  // 고습과 환기 타이밍: 구름 뒤로 해 + 열린 창
  ventTiming: (c) => (
    <>
      <Circle cx="40" cy="24" r="11" fill="#F2C94C" />
      <Path d="M24 40 a10 10 0 0 1 14 -12 a13 13 0 0 1 24 4 a9 9 0 0 1 2 18 h-38 a8 8 0 0 1 -2 -10 z" fill="#FFFFFF" stroke={c} strokeWidth="2.5" />
      <Rect x="70" y="30" width="34" height="44" rx="3" fill="#FFFFFF" stroke={FarmColors.frame} strokeWidth="3" />
      <Path d="M70 30 L58 22 L58 66 L70 74 Z" fill={FarmColors.glass} stroke={FarmColors.frame} strokeWidth="2.5" strokeLinejoin="round" />
      <Path d="M76 46 h20 M76 56 h14" stroke={c} strokeWidth="3" strokeLinecap="round" />
      <Line x1="12" y1="82" x2="108" y2="82" stroke={soil} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  // 적엽과 통풍: 아랫잎이 정리된 포기 + 바람
  leafThin: (c) => (
    <>
      <Line x1="50" y1="82" x2="50" y2="12" stroke={stem} strokeWidth="3.5" strokeLinecap="round" />
      <Ellipse cx="38" cy="22" rx="12" ry="5" fill={leaf} transform="rotate(-20 38 22)" />
      <Ellipse cx="62" cy="30" rx="12" ry="5" fill={leaf} transform="rotate(20 62 30)" />
      <Ellipse cx="38" cy="40" rx="12" ry="5" fill={leaf} transform="rotate(-20 38 40)" />
      <Circle cx="58" cy="44" r="5" fill={FarmColors.tomatoRed} />
      <Line x1="50" y1="58" x2="42" y2="62" stroke={stem} strokeWidth="2.5" strokeLinecap="round" />
      <Line x1="50" y1="66" x2="58" y2="70" stroke={stem} strokeWidth="2.5" strokeLinecap="round" />
      <Ellipse cx="96" cy="78" rx="10" ry="4" fill="#C9B98A" transform="rotate(10 96 78)" />
      <Path d="M68 56 h30 M72 64 h22 M66 48 h20" stroke={c} strokeWidth="3" strokeLinecap="round" />
      <Line x1="12" y1="84" x2="108" y2="84" stroke={soil} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  // 난방과 연료비: 불꽃 + 동전
  heater: (c) => (
    <>
      <Rect x="18" y="40" width="44" height="40" rx="6" fill="#FFFFFF" stroke={FarmColors.frame} strokeWidth="3" />
      <Path d="M40 70 C28 62 32 52 38 44 C38 52 44 52 44 46 C52 54 52 64 40 70 Z" fill={FarmColors.tomatoRed} />
      <Path d="M40 70 C35 66 36 60 40 56 C42 62 46 62 40 70 Z" fill="#F2C94C" />
      {[
        [86, 74],
        [86, 64],
        [86, 54],
      ].map(([x, y]) => (
        <Ellipse key={y} cx={x} cy={y} rx="16" ry="6" fill="#F2C94C" stroke={c} strokeWidth="2.5" />
      ))}
      <Path d="M80 30 l6 -12 l6 12" stroke={c} strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <Line x1="86" y1="18" x2="86" y2="40" stroke={c} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  // 정식: 모종 화분 → 땅에 심는 모종
  transplant: (c) => (
    <>
      <Line x1="10" y1="80" x2="110" y2="80" stroke={soil} strokeWidth="3" strokeLinecap="round" />
      <Path d="M18 56 L38 56 L35 72 L21 72 Z" fill="#FFFFFF" stroke={c} strokeWidth="3" strokeLinejoin="round" />
      <Seedling x={28} y={56} scale={0.8} />
      <Path d="M46 44 Q60 34 72 44" stroke={c} strokeWidth="3" fill="none" strokeLinecap="round" strokeDasharray="4 4" />
      <Path d="M68 40 l5 4 l-6 3" stroke={c} strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M70 80 Q84 74 98 80" fill={soil} />
      <Seedling x={84} y={78} />
    </>
  ),
  // 줄기와 열매의 균형: 저울 위 잎과 토마토
  vegetative: (c) => (
    <>
      <Line x1="60" y1="20" x2="60" y2="78" stroke={c} strokeWidth="3" strokeLinecap="round" />
      <Path d="M44 80 L76 80" stroke={c} strokeWidth="3" strokeLinecap="round" />
      <Line x1="22" y1="34" x2="98" y2="34" stroke={c} strokeWidth="3" strokeLinecap="round" />
      <Line x1="30" y1="34" x2="30" y2="46" stroke={c} strokeWidth="2" />
      <Line x1="90" y1="34" x2="90" y2="46" stroke={c} strokeWidth="2" />
      <Path d="M16 48 L44 48 Q30 62 16 48 Z" fill="#FFFFFF" stroke={c} strokeWidth="2.5" />
      <Path d="M76 48 L104 48 Q90 62 76 48 Z" fill="#FFFFFF" stroke={c} strokeWidth="2.5" />
      <Ellipse cx="26" cy="42" rx="7" ry="3.5" fill={leaf} transform="rotate(-20 26 42)" />
      <Ellipse cx="34" cy="42" rx="7" ry="3.5" fill={leaf} transform="rotate(20 34 42)" />
      <Circle cx="90" cy="41" r="7" fill={FarmColors.tomatoRed} />
      <Path d="M86 35 l4 2 l4 -2" stroke={stem} strokeWidth="2" fill="none" strokeLinecap="round" />
    </>
  ),
  // 토마토 꽃과 수정: 노란 꽃 + 뒤영벌
  pollinate: (c) => (
    <>
      <Path d="M40 84 Q42 60 50 46" stroke={stem} strokeWidth="3" fill="none" strokeLinecap="round" />
      {[0, 72, 144, 216, 288].map((deg) => {
        const a = ((deg - 90) * Math.PI) / 180;
        const x = 50 + Math.cos(a) * 10;
        const y = 38 + Math.sin(a) * 10;
        return <Ellipse key={deg} cx={x} cy={y} rx="7" ry="4" fill="#F2C94C" transform={`rotate(${deg} ${x} ${y})`} />;
      })}
      <Circle cx="50" cy="38" r="4" fill={FarmColors.tomatoOrange} />
      <Ellipse cx="88" cy="30" rx="11" ry="8" fill="#F2C94C" stroke={c} strokeWidth="2.5" />
      <Line x1="84" y1="23" x2="84" y2="37" stroke="#3A3A2E" strokeWidth="3" />
      <Line x1="91" y1="23" x2="91" y2="37" stroke="#3A3A2E" strokeWidth="3" />
      <Ellipse cx="84" cy="18" rx="6" ry="4" fill="#FFFFFF" stroke={c} strokeWidth="1.5" />
      <Ellipse cx="94" cy="18" rx="6" ry="4" fill="#FFFFFF" stroke={c} strokeWidth="1.5" />
      <Path d="M76 36 Q66 44 62 40" stroke={c} strokeWidth="2" fill="none" strokeDasharray="3 3" />
    </>
  ),
  // 열매가 익는 시간: 초록 → 주황 → 빨강 토마토
  ripening: (c) => (
    <>
      <Path d="M14 30 Q60 18 106 30" stroke={stem} strokeWidth="3" fill="none" strokeLinecap="round" />
      {[
        { x: 30, fill: FarmColors.tomatoGreen },
        { x: 60, fill: FarmColors.tomatoOrange },
        { x: 90, fill: FarmColors.tomatoRed },
      ].map(({ x, fill }) => (
        <Circle key={x} cx={x} cy={52} r={13} fill={fill} />
      ))}
      {[30, 60, 90].map((x) => (
        <Line key={x} x1={x} y1={26} x2={x} y2={39} stroke={stem} strokeWidth="2.5" />
      ))}
      <Path d="M24 76 L96 76" stroke={c} strokeWidth="3" strokeLinecap="round" />
      <Path d="M90 71 l6 5 l-6 5" stroke={c} strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  // 첫 수확: 토마토 담긴 바구니
  harvest: (c) => (
    <>
      <Path d="M26 44 Q60 8 94 44" stroke={c} strokeWidth="3" fill="none" strokeLinecap="round" />
      {[
        [42, 44],
        [60, 40],
        [78, 44],
        [51, 34],
        [69, 34],
      ].map(([x, y]) => (
        <Circle key={`${x}-${y}`} cx={x} cy={y} r="9" fill={FarmColors.tomatoRed} />
      ))}
      <Path d="M20 46 L100 46 L92 80 L28 80 Z" fill="#E9D3A8" stroke={c} strokeWidth="3" strokeLinejoin="round" />
      <Line x1="26" y1="58" x2="94" y2="58" stroke={c} strokeWidth="2" />
      <Line x1="29" y1="69" x2="91" y2="69" stroke={c} strokeWidth="2" />
    </>
  ),
  // 환기의 기본: 열린 천창 + 위로 빠지는 열기, 들어오는 바깥 공기
  // 단순 제어와 복합 환경제어: 왼쪽은 센서 하나 → 장비 하나 선 둘, 오른쪽은 센서 셋이 가운데 판단으로 모였다가 장비 셋으로
  control: (c) => (
    <>
      <Line x1="58" y1="14" x2="58" y2="78" stroke={c} strokeWidth="1.5" strokeDasharray="3 4" opacity={0.5} />
      {[30, 60].map((y) => (
        <Fragment key={y}>
          <Circle cx="12" cy={y} r="6" fill="#FFFFFF" stroke={c} strokeWidth="2.5" />
          <Line x1="18" y1={y} x2="38" y2={y} stroke={c} strokeWidth="2.5" strokeLinecap="round" />
          <Path d={`M38 ${y - 4} l6 4 l-6 4`} stroke={c} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <Rect x="44" y={y - 6} width="10" height="12" rx="2" fill="#F2C94C" stroke={c} strokeWidth="2" />
        </Fragment>
      ))}
      {[22, 45, 68].map((y) => (
        <Fragment key={y}>
          <Circle cx="68" cy={y} r="5" fill="#FFFFFF" stroke={c} strokeWidth="2.5" />
          <Path d={`M73 ${y} Q80 ${y} 84 45`} stroke={c} strokeWidth="2" fill="none" />
          <Path d={`M96 45 Q100 ${y} 106 ${y}`} stroke={c} strokeWidth="2" fill="none" />
          <Rect x="106" y={y - 5} width="9" height="10" rx="2" fill="#F2C94C" stroke={c} strokeWidth="2" />
        </Fragment>
      ))}
      <Rect x="83" y="37" width="14" height="16" rx="4" fill={c} />
    </>
  ),
  ventBasic: (c) => (
    <>
      <House color={c} />
      <Path d="M60 18 L84 6" stroke={c} strokeWidth="3" strokeLinecap="round" />
      {[44, 60].map((x) => (
        <Path key={x} d={`M${x} 62 Q${x - 4} 50 ${x} 40 Q${x + 4} 30 ${x + 2} 22`} stroke={FarmColors.tomatoRed} strokeWidth="2.5" fill="none" strokeLinecap="round" />
      ))}
      <Path d="M108 54 L84 54" stroke={c} strokeWidth="2.5" strokeLinecap="round" strokeDasharray="4 3" />
      <Path d="M90 49 l-6 5 l6 5" stroke={c} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <Seedling x={76} y={80} scale={0.9} />
    </>
  ),
  // 차광막: 해 + 그물 막 + 아래 그늘의 모종
  shadeNet: (c) => (
    <>
      <Circle cx="60" cy="14" r="9" fill={c} />
      <Path d="M14 36 L106 36" stroke={c} strokeWidth="3" strokeLinecap="round" />
      {Array.from({ length: 12 }, (_, i) => (
        <Line key={i} x1={18 + i * 8} y1={36} x2={22 + i * 8} y2={44} stroke={c} strokeWidth="2" />
      ))}
      <Path d="M14 44 L106 44" stroke={c} strokeWidth="2" strokeLinecap="round" />
      {[30, 60, 90].map((x) => (
        <Line key={x} x1={x} y1={20} x2={x} y2={30} stroke={c} strokeWidth="2.5" strokeLinecap="round" />
      ))}
      <Line x1="10" y1="82" x2="110" y2="82" stroke={soil} strokeWidth="3" strokeLinecap="round" />
      <Seedling x={46} y={82} />
      <Seedling x={76} y={82} />
    </>
  ),
  // 물 주기와 열과: 물방울 + 갈라진 토마토
  waterCrack: (c) => (
    <>
      {[
        [24, 22],
        [38, 34],
        [22, 48],
      ].map(([x, y]) => (
        <Path key={`${x}-${y}`} d={`M${x} ${y - 9} Q${x + 7} ${y} ${x} ${y + 5} Q${x - 7} ${y} ${x} ${y - 9} Z`} fill={c} />
      ))}
      <Circle cx="78" cy="52" r="24" fill={FarmColors.tomatoRed} />
      <Path d="M72 28 l6 6 l6 -6" stroke={stem} strokeWidth="3" fill="none" strokeLinecap="round" />
      <Path d="M70 40 L76 50 L70 58 L78 68" stroke="#FFF3D6" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  // 곁순 따기: 원줄기 + 잎겨드랑이 곁순에 가위
  sideShoot: (c) => (
    <>
      <Line x1="10" y1="84" x2="110" y2="84" stroke={soil} strokeWidth="3" strokeLinecap="round" />
      <Line x1="50" y1="84" x2="50" y2="10" stroke={stem} strokeWidth="4" strokeLinecap="round" />
      <Path d="M50 60 Q34 56 24 62" stroke={stem} strokeWidth="3" fill="none" strokeLinecap="round" />
      <Ellipse cx="24" cy="62" rx="9" ry="4.5" fill={leaf} />
      <Path d="M50 34 Q66 30 78 36" stroke={stem} strokeWidth="3" fill="none" strokeLinecap="round" />
      <Ellipse cx="80" cy="36" rx="9" ry="4.5" fill={leaf} />
      <Path d="M50 56 Q60 50 62 42" stroke={stem} strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <Ellipse cx="63" cy="40" rx="5" ry="3" fill={leaf} transform="rotate(-50 63 40)" />
      <Circle cx="80" cy="56" r="5" fill="none" stroke={c} strokeWidth="2.5" />
      <Circle cx="92" cy="60" r="5" fill="none" stroke={c} strokeWidth="2.5" />
      <Line x1="84" y1="54" x2="62" y2="46" stroke={c} strokeWidth="2.5" strokeLinecap="round" />
      <Line x1="88" y1="56" x2="64" y2="50" stroke={c} strokeWidth="2.5" strokeLinecap="round" />
    </>
  ),
  // 보광: 구름 + 등에서 나오는 빛
  growLight: (c) => (
    <>
      <Path d="M14 22 Q14 12 24 12 Q28 4 38 8 Q46 4 50 14 Q58 14 58 22 Z" fill="#D8D8CC" />
      <Rect x="64" y="12" width="40" height="8" rx="4" fill={c} />
      {[70, 84, 98].map((x) => (
        <Path key={x} d={`M${x} 24 L${x - 6} 52 M${x} 24 L${x + 6} 52`} stroke="#F2C94C" strokeWidth="2.5" strokeLinecap="round" />
      ))}
      <Line x1="10" y1="82" x2="110" y2="82" stroke={soil} strokeWidth="3" strokeLinecap="round" />
      <Seedling x={34} y={82} scale={0.9} />
      <Seedling x={84} y={82} />
    </>
  ),
  // 병해충 카드는 CardArt가 작물 그림으로 그림 (여기 오면 빈칸)
  pestPlant: () => null,
  // 해충 방제: 분무기 + 잎 위 해충에 X
  sprayBug: (c) => (
    <>
      <Sprayer color={c} />
      <Line x1="10" y1="84" x2="110" y2="84" stroke={soil} strokeWidth="3" strokeLinecap="round" />
      <Ellipse cx="90" cy="52" rx="18" ry="9" fill={leaf} transform="rotate(-15 90 52)" />
      <Circle cx="86" cy="50" r="4" fill="#5E7D2E" stroke={FarmColors.pestBug} strokeWidth="1" />
      <Circle cx="97" cy="47" r="3.4" fill="#5E7D2E" stroke={FarmColors.pestBug} strokeWidth="1" />
      <Path d="M78 36 L104 62 M104 36 L78 62" stroke={c} strokeWidth="3.5" strokeLinecap="round" />
    </>
  ),
  // 병 방제: 분무기 + 병 반점 든 잎에 보호막
  sprayLeaf: (c) => (
    <>
      <Sprayer color={c} />
      <Line x1="10" y1="84" x2="110" y2="84" stroke={soil} strokeWidth="3" strokeLinecap="round" />
      <Circle cx="90" cy="52" r="22" fill={c} opacity={0.12} stroke={c} strokeWidth="2.5" strokeDasharray="5 4" />
      <Ellipse cx="90" cy="52" rx="16" ry="8" fill={leaf} transform="rotate(-15 90 52)" />
      <Circle cx="85" cy="53" r="3" fill="#8A6038" />
      <Circle cx="96" cy="49" r="2.4" fill="#8A6038" />
    </>
  ),
};
