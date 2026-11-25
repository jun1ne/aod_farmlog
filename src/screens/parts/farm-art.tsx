import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { FarmColors } from '@/constants/theme';

/** 시작 화면 온실 3동 그림 (시안 기준) */
export function GreenhouseArt({ width = 300 }: { width?: number }) {
  const h = width * 0.42;
  const fruits = [
    [
      [0.16, 0.42, FarmColors.tomatoRed],
      [0.13, 0.58, FarmColors.tomatoRed],
    ],
    [
      [0.5, 0.38, FarmColors.tomatoRed],
      [0.46, 0.6, FarmColors.tomatoOrange],
    ],
    [[0.82, 0.48, FarmColors.tomatoOrange]],
  ] as const;
  return (
    <Svg width={width} height={h} viewBox="0 0 300 126">
      <Rect x="0" y="104" width="300" height="22" fill={FarmColors.soil} />
      {[0, 1, 2].map((i) => {
        const x = 10 + i * 93;
        return (
          <Path
            key={i}
            d={`M${x} 104 V40 Q${x + 46.5} -2 ${x + 93} 40 V104 Z`}
            fill={FarmColors.glass}
            stroke={FarmColors.frame}
            strokeWidth="3"
          />
        );
      })}
      {[0.17, 0.5, 0.83].map((cx, i) => (
        <Line key={i} x1={cx * 300} y1="52" x2={cx * 300} y2="104" stroke={FarmColors.stem} strokeWidth="3.5" />
      ))}
      {[0.17, 0.5, 0.83].flatMap((cx, i) => [
        <Circle key={`l${i}a`} cx={cx * 300 - 12} cy="62" r="9" fill={FarmColors.leaf} />,
        <Circle key={`l${i}b`} cx={cx * 300 + 11} cy="74" r="9" fill={FarmColors.leaf} />,
      ])}
      {fruits.flatMap((group, gi) =>
        group.map(([fx, fy, color], fi) => (
          <Circle key={`f${gi}${fi}`} cx={fx * 300 + 8} cy={fy * 126} r="6.5" fill={color} />
        )),
      )}
    </Svg>
  );
}

/** 플레이 화면 토마토 화분 그림. 활력(0~100)이 낮으면 잎이 노랗게 */
export function TomatoPlant({ vitality = 80, fruits = 3, size = 110 }: { vitality?: number; fruits?: number; size?: number }) {
  const leaf = vitality >= 50 ? FarmColors.leaf : '#B7B04A';
  const fruitColors = [FarmColors.tomatoOrange, FarmColors.tomatoGreen, FarmColors.tomatoGreen, FarmColors.tomatoRed];
  const fruitSpots = [
    [62, 22],
    [36, 46],
    [62, 70],
    [40, 30],
  ];
  return (
    <Svg width={size} height={size * 1.4} viewBox="0 0 100 140">
      <Line x1="50" y1="8" x2="50" y2="118" stroke={FarmColors.stem} strokeWidth="4" />
      <Path d="M50 40 Q30 32 22 42 Q34 50 50 44 Z" fill={leaf} />
      <Path d="M50 56 Q72 48 80 58 Q66 66 50 60 Z" fill={leaf} />
      <Path d="M50 76 Q30 70 22 80 Q36 88 50 82 Z" fill={leaf} />
      {fruitSpots.slice(0, Math.max(0, Math.min(4, fruits))).map(([x, y], i) => (
        <Circle key={i} cx={x} cy={y} r="8" fill={fruitColors[i]} />
      ))}
      <Rect x="26" y="112" width="48" height="24" rx="4" fill={FarmColors.soil} />
    </Svg>
  );
}

/** 이벤트 아이콘 (해·눈송이·물방울) */
export function EventIcon({ kind, size = 36, color }: { kind: 'heat' | 'cold' | 'humid' | 'dark'; size?: number; color: string }) {
  if (kind === 'heat') {
    return (
      <Svg width={size} height={size} viewBox="0 0 40 40">
        <Circle cx="20" cy="20" r="7" fill="none" stroke={color} strokeWidth="3" />
        {Array.from({ length: 8 }, (_, i) => {
          const a = (i * Math.PI) / 4;
          return (
            <Line
              key={i}
              x1={20 + Math.cos(a) * 11}
              y1={20 + Math.sin(a) * 11}
              x2={20 + Math.cos(a) * 16}
              y2={20 + Math.sin(a) * 16}
              stroke={color}
              strokeWidth="3"
              strokeLinecap="round"
            />
          );
        })}
      </Svg>
    );
  }
  if (kind === 'cold') {
    return (
      <Svg width={size} height={size} viewBox="0 0 40 40">
        {[0, 60, 120].map((deg) => {
          const a = (deg * Math.PI) / 180;
          return (
            <Line
              key={deg}
              x1={20 - Math.cos(a) * 15}
              y1={20 - Math.sin(a) * 15}
              x2={20 + Math.cos(a) * 15}
              y2={20 + Math.sin(a) * 15}
              stroke={color}
              strokeWidth="3"
              strokeLinecap="round"
            />
          );
        })}
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      <Path d="M20 5 C14 15 10 20 10 25 A10 10 0 0 0 30 25 C30 20 26 15 20 5 Z" fill="none" stroke={color} strokeWidth="3" />
    </Svg>
  );
}

/** 멘토 박 농부 얼굴 */
export function MentorFace({ size = 52 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 52 52">
      <Circle cx="26" cy="26" r="26" fill={FarmColors.tomatoOrange} />
      <Circle cx="26" cy="30" r="12" fill="#FBE3C4" />
      <Path d="M12 25 Q26 10 40 25 Z" fill="#7A4A1E" />
      <Circle cx="22" cy="30" r="1.8" fill="#3A2B20" />
      <Circle cx="30" cy="30" r="1.8" fill="#3A2B20" />
    </Svg>
  );
}
