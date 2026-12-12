import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Line, Polyline, Text as SvgText } from 'react-native-svg';

import { FontFamily } from '@/constants/theme';

export type ChartLine = {
  values: (number | null)[];
  color: string;
  width?: number;
  /** 점선으로 그리기 (예: 내 선택 선) */
  dashed?: boolean;
};

export type ChartThreshold = {
  value: number;
  color: string;
  label?: string;
};

type Props = {
  lines: ChartLine[];
  thresholds?: ChartThreshold[];
  height?: number;
  /** x축 아래 글자 (예: ["1일", "2일", "3일"]) — 같은 간격으로 놓음 */
  xLabels?: string[];
  /** 그래프에 몇 점까지 그릴지 (많으면 줄여서 그림) */
  maxPoints?: number;
};

/** 값 배열을 n개 점으로 줄임 (구간 평균) */
function downsample(values: (number | null)[], n: number) {
  if (values.length <= n) return values;
  const step = values.length / n;
  return Array.from({ length: n }, (_, i) => {
    const part = values.slice(Math.floor(i * step), Math.floor((i + 1) * step)).filter((v): v is number => v !== null);
    return part.length ? part.reduce((a, b) => a + b, 0) / part.length : null;
  });
}

/** 온도 꺾은선 그래프 (위험·주의선 포함) */
export function TempChart({ lines, thresholds = [], height = 90, xLabels, maxPoints = 56 }: Props) {
  const [width, setWidth] = useState(0);
  const pad = { top: 14, bottom: xLabels ? 18 : 6, left: 4, right: 4 };

  const sampled = lines.map((l) => ({ ...l, values: downsample(l.values, maxPoints) }));
  const all = [
    ...sampled.flatMap((l) => l.values.filter((v): v is number => v !== null)),
    ...thresholds.map((t) => t.value),
  ];
  const min = all.length ? Math.min(...all) - 1 : 0;
  const max = all.length ? Math.max(...all) + 1 : 1;
  const innerW = Math.max(1, width - pad.left - pad.right);
  const innerH = height - pad.top - pad.bottom;
  const y = (v: number) => pad.top + innerH - ((v - min) / (max - min || 1)) * innerH;

  return (
    <View style={[styles.box, { height }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? (
        <Svg width={width} height={height}>
          {thresholds.map((t) => (
            <Line
              key={t.value}
              x1={pad.left}
              x2={width - pad.right}
              y1={y(t.value)}
              y2={y(t.value)}
              stroke={t.color}
              strokeWidth={1.2}
              strokeDasharray="5 4"
            />
          ))}
          {thresholds.map((t) =>
            t.label ? (
              <SvgText
                key={`${t.value}-label`}
                x={width - pad.right - 2}
                // 선이 맨 위에 붙으면 글자가 위로 잘리니 그때는 선 아래에 씀
                y={y(t.value) - 4 < 12 ? y(t.value) + 13 : y(t.value) - 4}
                fill={t.color}
                fontSize={11}
                fontFamily={FontFamily.medium}
                textAnchor="end">
                {t.label}
              </SvgText>
            ) : null,
          )}
          {sampled.map((l, li) => {
            const n = l.values.length;
            const points = l.values
              .map((v, i) => (v === null ? null : `${pad.left + (i / Math.max(1, n - 1)) * innerW},${y(v)}`))
              .filter(Boolean)
              .join(' ');
            return (
              <Polyline
                key={li}
                points={points}
                fill="none"
                stroke={l.color}
                strokeWidth={l.width ?? 2.5}
                strokeDasharray={l.dashed ? '4 3' : undefined}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            );
          })}
          {xLabels?.map((label, i) => (
            <SvgText
              key={label}
              x={pad.left + ((i + 0.5) / xLabels.length) * innerW}
              y={height - 4}
              fill="#7A6A5A"
              fontSize={11}
              fontFamily={FontFamily.regular}
              textAnchor="middle">
              {label}
            </SvgText>
          ))}
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: '100%' },
});
