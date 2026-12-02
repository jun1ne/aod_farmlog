import Svg, { Circle, Line, Path, Rect } from "react-native-svg";

import { FarmColors } from "@/constants/theme";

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
        <Line
          key={i}
          x1={cx * 300}
          y1="52"
          x2={cx * 300}
          y2="104"
          stroke={FarmColors.stem}
          strokeWidth="3.5"
        />
      ))}
      {[0.17, 0.5, 0.83].flatMap((cx, i) => [
        <Circle
          key={`l${i}a`}
          cx={cx * 300 - 12}
          cy="62"
          r="9"
          fill={FarmColors.leaf}
        />,
        <Circle
          key={`l${i}b`}
          cx={cx * 300 + 11}
          cy="74"
          r="9"
          fill={FarmColors.leaf}
        />,
      ])}
      {fruits.flatMap((group, gi) =>
        group.map(([fx, fy, color], fi) => (
          <Circle
            key={`f${gi}${fi}`}
            cx={fx * 300 + 8}
            cy={fy * 126}
            r="6.5"
            fill={color}
          />
        )),
      )}
    </Svg>
  );
}

/** 그림에 보이는 해충 (점수가 주의 40 이상인 것) */
export type PlantPest = {
  id: "thrips" | "whitefly" | "spiderMite" | "aphid";
  danger: boolean;
};

/** 두 색을 t(0~1)만큼 섞기 */
function mix(a: string, b: string, t: number) {
  const k = Math.max(0, Math.min(1, t));
  const ch = (c: string, i: number) =>
    parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  const v = [0, 1, 2].map((i) =>
    Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * k)
      .toString(16)
      .padStart(2, "0"),
  );
  return `#${v.join("")}`;
}

// 잎에서 열매에 가리지 않는 자리 (반점·해충을 놓는 곳, 잎 3장을 돌아가며)
const LEAF_SPOTS = [
  [28, 40],
  [73, 56],
  [31, 79],
  [78, 58],
  [40, 80],
  [67, 55],
] as const;
const BUG_SPOTS = [
  [25, 38],
  [77, 53],
  [26, 76],
  [43, 83],
] as const;

/** 해충 한 마리: 진딧물·총채벌레·가루이·응애를 색·모양으로 구분 (작게, 잎 위) */
function Bug({ id, x, y }: { id: PlantPest['id']; x: number; y: number }) {
  const line = FarmColors.pestBug;
  if (id === 'whitefly')
    return (
      <>
        <Circle cx={x - 3.6} cy={y} r="4.2" fill="#FFFFFF" stroke={line} strokeWidth="1" />
        <Circle cx={x + 3.6} cy={y} r="4.2" fill="#FFFFFF" stroke={line} strokeWidth="1" />
      </>
    );
  if (id === 'thrips')
    return <Rect x={x - 6.5} y={y - 2} width="13" height="4" rx="2" fill="#E0B526" stroke={line} strokeWidth="0.8" />;
  if (id === 'spiderMite')
    return (
      <>
        <Circle cx={x} cy={y} r="2.6" fill="#C0392B" />
        <Circle cx={x + 5} cy={y + 2.6} r="2.2" fill="#C0392B" />
        <Circle cx={x - 4} cy={y + 3.2} r="2" fill="#C0392B" />
      </>
    );
  return <Circle cx={x} cy={y} r="4.6" fill="#5E7D2E" stroke={line} strokeWidth="1" />;
}

/**
 * 플레이 화면 토마토 화분 그림
 * - 활력(0~100)이 낮거나 잎 피해(%)가 쌓이면 잎이 누렇게, 잎 피해 8%마다 갈색 반점 1개(최대 6)
 * - 병든 포기(%)가 있으면 잎에 바이러스 얼룩(모자이크)과 오그라든 새 잎
 * - 주의 이상인 해충은 잎 위에 작게 (위험이면 2마리)
 */
export function TomatoPlant({
  vitality = 80,
  fruits = 3,
  size = 110,
  leafPct = 0,
  plantPct = 0,
  pests = [],
}: {
  vitality?: number;
  fruits?: number;
  size?: number;
  leafPct?: number;
  plantPct?: number;
  pests?: PlantPest[];
}) {
  const sick = Math.max(vitality >= 50 ? 0 : 0.8, leafPct / 50);
  const leaf = mix(FarmColors.leaf, FarmColors.leafSick, sick);
  const spots = Math.min(LEAF_SPOTS.length, Math.floor(leafPct / 8));
  const mottled = plantPct >= 3;
  const fruitColors = [
    FarmColors.tomatoOrange,
    FarmColors.tomatoGreen,
    FarmColors.tomatoGreen,
    FarmColors.tomatoRed,
  ];
  const fruitSpots = [
    [62, 22],
    [36, 46],
    [62, 70],
    [40, 30],
  ];
  const bugs = pests
    .flatMap((p) => (p.danger ? [p.id, p.id] : [p.id]))
    .slice(0, BUG_SPOTS.length);
  return (
    <Svg width={size} height={size * 1.4} viewBox="0 0 100 140">
      <Line
        x1="50"
        y1="8"
        x2="50"
        y2="118"
        stroke={FarmColors.stem}
        strokeWidth="4"
      />
      <Path d="M50 40 Q30 32 22 42 Q34 50 50 44 Z" fill={leaf} />
      <Path d="M50 56 Q72 48 80 58 Q66 66 50 60 Z" fill={leaf} />
      <Path d="M50 76 Q30 70 22 80 Q36 88 50 82 Z" fill={leaf} />
      {mottled ? (
        <>
          <Circle cx="29" cy="42" r="3.6" fill={FarmColors.leafMottle} />
          <Circle cx="71" cy="57" r="4" fill={FarmColors.leafMottle} />
          <Circle cx="35" cy="80" r="3.6" fill={FarmColors.leafMottle} />
          {/* 오그라든 새 잎 (바이러스에 걸리면 생장점 잎이 작게 말림) */}
          <Path
            d="M50 14 Q60 8 64 14 Q58 17 50 16 Z"
            fill={FarmColors.leafSick}
          />
        </>
      ) : null}
      {fruitSpots
        .slice(0, Math.max(0, Math.min(4, fruits)))
        .map(([x, y], i) => (
          <Circle key={i} cx={x} cy={y} r="8" fill={fruitColors[i]} />
        ))}
      {LEAF_SPOTS.slice(0, spots).map(([x, y], i) => (
        <Circle
          key={`s${i}`}
          cx={x}
          cy={y}
          r="3.6"
          fill={FarmColors.leafSpot}
        />
      ))}
      {bugs.map((id, i) => (
        <Bug key={`b${i}`} id={id} x={BUG_SPOTS[i][0]} y={BUG_SPOTS[i][1]} />
      ))}
      <Rect
        x="26"
        y="112"
        width="48"
        height="24"
        rx="4"
        fill={FarmColors.soil}
      />
    </Svg>
  );
}

/** 이벤트 아이콘 (해·눈송이·물방울) */
export function EventIcon({
  kind,
  size = 36,
  color,
}: {
  kind: "heat" | "cold" | "humid" | "dark";
  size?: number;
  color: string;
}) {
  if (kind === "heat") {
    return (
      <Svg width={size} height={size} viewBox="0 0 40 40">
        <Circle
          cx="20"
          cy="20"
          r="7"
          fill="none"
          stroke={color}
          strokeWidth="3"
        />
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
  if (kind === "cold") {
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
