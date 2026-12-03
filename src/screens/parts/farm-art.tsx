import Svg, { Circle, Ellipse, Line, Path, Rect } from 'react-native-svg';

import { FarmColors } from '@/constants/theme';
import type { MentorMood } from '@/engine';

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

/** 이벤트 아이콘 (해·눈송이·물방울) */
export function EventIcon({
  kind,
  size = 36,
  color,
}: {
  kind: 'heat' | 'cold' | 'humid' | 'dark';
  size?: number;
  color: string;
}) {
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
      <Path
        d="M20 5 C14 15 10 20 10 25 A10 10 0 0 0 30 25 C30 20 26 15 20 5 Z"
        fill="none"
        stroke={color}
        strokeWidth="3"
      />
    </Svg>
  );
}

/** 멘토 박 농부 얼굴 */
/** 박 농부 표정별 바탕색: 편안 = 주황, 걱정 = 노랑, 놀람 = 빨강 (작은 크기에서도 단계가 한눈에 보이게) */
export const MOOD_COLOR: Record<MentorMood, string> = { calm: '#E8A33A', worried: '#F2C230', alarmed: '#E0503A' };

export function MentorFace({ size = 56, mood = 'calm' }: { size?: number; mood?: MentorMood }) {
  const ink = '#3A2B20';
  return (
    <Svg width={size} height={size} viewBox="0 0 52 52">
      <Circle cx="26" cy="26" r="26" fill={MOOD_COLOR[mood]} />
      <Circle cx="26" cy="30" r="13" fill="#FBE3C4" />
      <Path d="M11 25 Q26 9 41 25 Z" fill="#7A4A1E" />
      {mood === 'calm' ? (
        <>
          {/* 웃는 눈(아치) + 큰 웃음 + 볼 */}
          <Path d="M19.5 30 Q22 27 24.5 30" stroke={ink} strokeWidth="1.8" fill="none" strokeLinecap="round" />
          <Path d="M27.5 30 Q30 27 32.5 30" stroke={ink} strokeWidth="1.8" fill="none" strokeLinecap="round" />
          <Path d="M20.5 34 Q26 40.5 31.5 34 Z" fill={ink} />
          <Circle cx="18" cy="34" r="2.2" fill="#F2A7A0" opacity={0.8} />
          <Circle cx="34" cy="34" r="2.2" fill="#F2A7A0" opacity={0.8} />
        </>
      ) : mood === 'worried' ? (
        <>
          {/* 안쪽이 올라간 굵은 눈썹 + 처진 입 + 땀 한 방울 */}
          <Line x1="18.5" y1="27.5" x2="24" y2="25" stroke={ink} strokeWidth="1.8" strokeLinecap="round" />
          <Line x1="28" y1="25" x2="33.5" y2="27.5" stroke={ink} strokeWidth="1.8" strokeLinecap="round" />
          <Circle cx="22" cy="30.5" r="2" fill={ink} />
          <Circle cx="30" cy="30.5" r="2" fill={ink} />
          <Path d="M21 38 Q26 33.5 31 38" stroke={ink} strokeWidth="1.8" fill="none" strokeLinecap="round" />
          <Path d="M39 26 Q41.8 30.5 39 32.4 Q36.2 30.5 39 26 Z" fill="#7FB8E0" />
        </>
      ) : (
        <>
          {/* 크게 뜬 눈 + 쳐든 눈썹 + 벌린 입 + 땀 두 방울 */}
          <Line x1="18" y1="24.5" x2="24" y2="23" stroke={ink} strokeWidth="1.8" strokeLinecap="round" />
          <Line x1="28" y1="23" x2="34" y2="24.5" stroke={ink} strokeWidth="1.8" strokeLinecap="round" />
          <Circle cx="22" cy="29.5" r="3.2" fill="#FFFFFF" stroke={ink} strokeWidth="1" />
          <Circle cx="30" cy="29.5" r="3.2" fill="#FFFFFF" stroke={ink} strokeWidth="1" />
          <Circle cx="22" cy="29.8" r="1.4" fill={ink} />
          <Circle cx="30" cy="29.8" r="1.4" fill={ink} />
          <Ellipse cx="26" cy="37.5" rx="3.4" ry="3.8" fill={ink} />
          <Path d="M39.5 25 Q42.3 29.5 39.5 31.4 Q36.7 29.5 39.5 25 Z" fill="#7FB8E0" />
          <Path d="M12.5 27 Q14.8 30.8 12.5 32.4 Q10.2 30.8 12.5 27 Z" fill="#7FB8E0" />
        </>
      )}
    </Svg>
  );
}
