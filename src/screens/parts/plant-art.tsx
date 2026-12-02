import Svg, { Circle, Ellipse, Line, Path, Rect } from 'react-native-svg';

import { FarmColors } from '@/constants/theme';
import type { RiskId } from '@/engine';

/**
 * 플레이 화면 "내 토마토" 그림 (담당: 최준원)
 *
 * 1) 자라는 단계 (작기 진행률 progress 0~1, 정식 = 1화방 개화 — 생육 로직 기준)
 *    0 정식 직후: 키 작음, 첫 꽃송이 / 1 꽃·첫 열매 / 2 열매가 굵어짐 / 3 아래 화방부터 붉게 익음
 * 2) 잘 자라는 정도 (활력 vitality): 좋음 70↑ 잎이 크고 열매 많음 / 보통 / 약함 40 미만 잎이 작고 처지고 열매 적음
 * 3) 병해충 증상 (주의 이상인 것 4개까지, 위험이면 표시가 더 많음): 병마다 실제 증상 모양을 단순하게 그림
 *    근거는 06 문서 4·5절 병해충 설명 (잎마름역병 = 큰 갈색 무름 반점, 겹무늬병 = 겹 동그라미 무늬 등)
 * 4) 잎 피해율(%)만큼 잎 전체가 누렇게
 */

export type PlantSymptom = { id: RiskId; danger: boolean };

const POT_Y = 112;
const LEAF_GREEN = FarmColors.leaf;
const INK = FarmColors.pestBug;

/** 두 색을 t(0~1)만큼 섞기 */
function mix(a: string, b: string, t: number) {
  const k = Math.max(0, Math.min(1, t));
  const ch = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  const v = [0, 1, 2].map((i) =>
    Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * k)
      .toString(16)
      .padStart(2, '0'),
  );
  return `#${v.join('')}`;
}

type LeafPos = { y: number; s: 1 | -1; cx: number; cy: number };

function leafPath(y: number, s: number, len: number, droop: boolean) {
  const tipY = droop ? y + 12 : y + 1;
  const x = (k: number) => 50 + s * len * k;
  return `M50 ${y} Q${x(0.55)} ${y - 7} ${x(1)} ${tipY} Q${x(0.5)} ${y + 8} 50 ${y + 5} Z`;
}

/** 해충 한 마리: 진딧물 초록 동그라미, 가루이 흰 날개 2개, 총채벌레 노란 막대, 응애 빨간 점 3개 */
function Bug({ id, x, y }: { id: RiskId; x: number; y: number }) {
  if (id === 'whitefly')
    return (
      <>
        <Circle cx={x - 3.4} cy={y} r="3.8" fill="#FFFFFF" stroke={INK} strokeWidth="0.9" />
        <Circle cx={x + 3.4} cy={y} r="3.8" fill="#FFFFFF" stroke={INK} strokeWidth="0.9" />
      </>
    );
  if (id === 'thrips')
    return <Rect x={x - 6} y={y - 1.8} width="12" height="3.6" rx="1.8" fill="#E0B526" stroke={INK} strokeWidth="0.7" />;
  if (id === 'spiderMite')
    return (
      <>
        <Circle cx={x} cy={y} r="2.4" fill="#C0392B" />
        <Circle cx={x + 4.6} cy={y + 2.4} r="2" fill="#C0392B" />
        <Circle cx={x - 3.8} cy={y + 3} r="1.8" fill="#C0392B" />
      </>
    );
  return <Circle cx={x} cy={y} r="4.2" fill="#5E7D2E" stroke={INK} strokeWidth="0.9" />;
}

/** 잎 위 증상 하나 */
function LeafMark({ id, x, y }: { id: RiskId; x: number; y: number }) {
  switch (id) {
    case 'lateBlight': // 잎마름역병: 잎 가장자리부터 번지는 큰 암갈색 무름 반점
      return (
        <Path
          d={`M${x - 5} ${y} Q${x - 3} ${y - 4.5} ${x + 2} ${y - 3.5} Q${x + 6} ${y} ${x + 2} ${y + 3.5} Q${x - 2} ${y + 4.5} ${x - 5} ${y} Z`}
          fill="#4A2E1A"
          opacity={0.9}
        />
      );
    case 'earlyBlight': // 겹무늬병: 겹 동그라미(과녁) 무늬 갈색 반점
      return (
        <>
          <Circle cx={x} cy={y} r="3.6" fill="#8A6038" />
          <Circle cx={x} cy={y} r="2.2" fill="none" stroke="#3E2A18" strokeWidth="0.8" />
          <Circle cx={x} cy={y} r="0.8" fill="#3E2A18" />
        </>
      );
    case 'leafMold': // 잎곰팡이병: 잎 앞면의 연노랑 얼룩 (뒷면엔 곰팡이)
      return <Ellipse cx={x} cy={y} rx="5" ry="3" fill="#E8E07A" />;
    case 'powderyMildew': // 흰가루병: 밀가루를 뿌린 듯한 흰 가루
      return (
        <>
          <Circle cx={x - 2.6} cy={y - 0.6} r="1.7" fill="#FFFFFF" />
          <Circle cx={x + 0.4} cy={y + 1.2} r="1.9" fill="#FFFFFF" />
          <Circle cx={x + 3} cy={y - 1} r="1.5" fill="#FFFFFF" />
          <Circle cx={x + 0.6} cy={y - 2.2} r="1.2" fill="#FFFFFF" />
        </>
      );
    case 'tswv': // 반점위조바이러스: 동그란 갈색 고리 무늬
      return (
        <>
          <Circle cx={x} cy={y} r="2.8" fill="none" stroke="#8A5A2B" strokeWidth="1.3" />
          <Circle cx={x} cy={y} r="0.9" fill="#8A5A2B" />
        </>
      );
    case 'mosaic':
    case 'cmv': // 모자이크병·오이모자이크바이러스: 연한색·짙은색 얼룩덜룩
      return (
        <>
          <Ellipse cx={x - 2.4} cy={y} rx="2.8" ry="2" fill={FarmColors.leafMottle} />
          <Ellipse cx={x + 2.6} cy={y + 0.6} rx="2.4" ry="1.8" fill="#2F6B2A" />
        </>
      );
    default:
      return null;
  }
}

const LEAF_SYMPTOMS = new Set<RiskId>(['lateBlight', 'earlyBlight', 'leafMold', 'powderyMildew', 'tswv', 'mosaic', 'cmv']);
const PESTS = new Set<RiskId>(['thrips', 'whitefly', 'spiderMite', 'aphid']);

export function TomatoPlant({
  size = 110,
  progress = 0,
  vitality = 80,
  leafPct = 0,
  symptoms = [],
}: {
  size?: number;
  /** 작기 진행률 0~1 */
  progress?: number;
  vitality?: number;
  /** 잎 피해율 % (pestDamageSummary) */
  leafPct?: number;
  /** 주의 이상인 병해충 (점수 높은 순) */
  symptoms?: PlantSymptom[];
}) {
  const stage = progress < 0.15 ? 0 : progress < 0.4 ? 1 : progress < 0.7 ? 2 : 3;
  const vigor = vitality >= 70 ? 2 : vitality >= 40 ? 1 : 0;
  const has = (id: RiskId) => symptoms.some((x) => x.id === id);
  const wilt = has('bacterialWilt') || has('rootRot');
  const droop = wilt || vigor === 0;

  const stemTop = [54, 34, 18, 12][stage];
  const len = [15, 19, 23, 25][stage] * [0.75, 0.9, 1][vigor];
  const leafColor = mix(LEAF_GREEN, FarmColors.leafSick, Math.max(vigor === 0 ? 0.45 : 0, wilt ? 0.3 : 0, leafPct / 50));

  // 잎: 아래에서 위로 13 간격, 좌우 번갈아
  const leaves: LeafPos[] = [];
  for (let y = 98, i = 0; y > stemTop + 6; y -= 13, i++) {
    const s = i % 2 === 0 ? -1 : 1;
    leaves.push({ y, s, cx: 50 + s * len * 0.7, cy: y + (droop ? 6 : 2) });
  }

  // 열매 화방: 잎 반대쪽, 아래 화방부터
  const trussSlots = [
    { y: 88, s: 1 },
    { y: 72, s: -1 },
    { y: 56, s: 1 },
    { y: 40, s: -1 },
  ].filter((t) => t.y > stemTop + 4);
  let trusses = [0, 1, 2, 3][stage] + (vigor === 2 && stage >= 2 ? 1 : 0) - (vigor === 0 && stage >= 1 ? 1 : 0);
  trusses = Math.max(0, Math.min(trussSlots.length, trusses));
  const fruitR = [0, 4, 6.2, 7.2][stage] * (vigor === 0 ? 0.85 : 1);
  const fruitColor = (i: number) =>
    stage === 3 ? [FarmColors.tomatoRed, FarmColors.tomatoOrange][i] ?? FarmColors.tomatoGreen : FarmColors.tomatoGreen;
  const fruits = trussSlots.slice(0, trusses).flatMap((t, i) => [
    { x: 50 + t.s * 9, y: t.y, c: fruitColor(i) },
    { x: 50 + t.s * 16, y: t.y + 3, c: fruitColor(i) },
  ]);
  // 꽃: 열매 맺은 화방 바로 위 (익는 단계 전까지), 정식 직후엔 줄기 끝
  const flowerSlot = stage === 0 ? { y: stemTop + 8, s: 1 } : stage < 3 ? trussSlots[trusses] : undefined;

  // 증상 놓을 자리: 잎 증상은 아래 잎부터(겹무늬병은 아래 잎에서 시작), 해충은 잎 윗면
  const leafMarks: { id: RiskId; x: number; y: number }[] = [];
  const bugs: { id: RiskId; x: number; y: number }[] = [];
  let leafSlot = 0;
  let bugSlot = leaves.length - 1;
  for (const sym of symptoms.slice(0, 4)) {
    const reps = LEAF_SYMPTOMS.has(sym.id) ? (sym.danger ? 3 : 2) : sym.danger ? 2 : 1;
    for (let r = 0; r < reps && leaves.length; r++) {
      if (LEAF_SYMPTOMS.has(sym.id)) {
        const lf = leaves[leafSlot++ % leaves.length];
        leafMarks.push({ id: sym.id, x: lf.cx, y: lf.cy });
      } else if (PESTS.has(sym.id)) {
        const lf = leaves[(bugSlot-- + leaves.length) % leaves.length];
        bugs.push({ id: sym.id, x: lf.cx + lf.s * 3, y: lf.cy - 5 });
      }
    }
  }
  const midStem = (stemTop + POT_Y) / 2;
  const grayOn = fruits[0] ?? (flowerSlot ? { x: 50 + flowerSlot.s * 10, y: flowerSlot.y } : undefined);

  return (
    <Svg width={size} height={size * 1.4} viewBox="0 0 100 140">
      <Line x1="50" y1={stemTop} x2="50" y2={POT_Y + 2} stroke={FarmColors.stem} strokeWidth="4" />
      {leaves.map((lf, i) => (
        <Path key={`l${i}`} d={leafPath(lf.y, lf.s, len, droop)} fill={leafColor} />
      ))}
      {/* 황화잎말림바이러스: 꼭대기 새 잎이 작고 노랗게 말림 */}
      {has('tylcv') ? (
        <Path
          d={`M50 ${stemTop + 2} Q58 ${stemTop - 6} 63 ${stemTop + 1} Q58 ${stemTop + 1} 56 ${stemTop + 5} Q53 ${stemTop + 2} 50 ${stemTop + 4} Z`}
          fill="#D8C84A"
        />
      ) : null}
      {flowerSlot ? (
        <>
          {[0, 72, 144, 216, 288].map((deg) => (
            <Circle
              key={deg}
              cx={50 + flowerSlot.s * 11 + 2.6 * Math.cos((deg * Math.PI) / 180)}
              cy={flowerSlot.y + 2.6 * Math.sin((deg * Math.PI) / 180)}
              r="1.9"
              fill="#F2D23C"
            />
          ))}
          <Circle cx={50 + flowerSlot.s * 11} cy={flowerSlot.y} r="1.3" fill="#C99A1E" />
        </>
      ) : null}
      {fruits.map((f, i) => (
        <Circle key={`f${i}`} cx={f.x} cy={f.y} r={fruitR} fill={f.c} />
      ))}
      {/* 궤양병: 줄기에 갈색 줄무늬 / 뿌리역병: 줄기 밑동이 검게 */}
      {has('canker') ? <Rect x="48.2" y={midStem - 8} width="3.6" height="18" rx="1.5" fill="#6B4A2A" /> : null}
      {has('rootRot') ? <Rect x="48" y={POT_Y - 14} width="4" height="16" fill="#3E2A1C" /> : null}
      {leafMarks.map((m, i) => (
        <LeafMark key={`m${i}`} {...m} />
      ))}
      {/* 잿빛곰팡이병: 열매(없으면 꽃)에 회색 솜털 곰팡이 */}
      {has('grayMold') && grayOn ? (
        <>
          <Circle cx={grayOn.x} cy={grayOn.y} r="4.8" fill="#9A9A92" />
          {[
            [-2.4, -2],
            [2.2, -2.4],
            [2.8, 1.6],
            [-2, 2.4],
          ].map(([dx, dy], i) => (
            <Circle key={`g${i}`} cx={grayOn.x + dx} cy={grayOn.y + dy} r="1.4" fill="#D0D0C8" />
          ))}
        </>
      ) : null}
      {/* 균핵병: 줄기에 흰 솜 같은 곰팡이 + 검은 균핵 */}
      {has('whiteMold') ? (
        <>
          <Ellipse cx="50" cy={midStem} rx="4.6" ry="6.5" fill="#F4F4F0" stroke="#D6D6CF" strokeWidth="0.6" />
          <Circle cx="49" cy={midStem - 1.5} r="1.2" fill="#222" />
          <Circle cx="51.4" cy={midStem + 2} r="1" fill="#222" />
        </>
      ) : null}
      {bugs.map((b, i) => (
        <Bug key={`b${i}`} {...b} />
      ))}
      <Rect x="26" y={POT_Y} width="48" height="24" rx="4" fill={FarmColors.soil} />
    </Svg>
  );
}
