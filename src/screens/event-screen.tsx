import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { Colors, FarmColors, Spacing } from '@/constants/theme';
import { getChoices, LABOR_PER_WEEK, type EventKind } from '@/engine';

import { useGame } from './game-store';
import { EventIcon } from './parts/farm-art';
import { GameLayout } from './parts/game-layout';
import { TempChart, type ChartThreshold } from './parts/temp-chart';
import { GameButton, HomeButton } from './parts/widgets';

/** 위기 종류별 그래프 기준선과 강조색 */
const KIND_STYLE: Record<EventKind, { color: string; soft: string; thresholds: ChartThreshold[]; series: 'temp' | 'humidity' }> = {
  heat: {
    color: Colors.danger,
    soft: Colors.dangerSoft,
    series: 'temp',
    thresholds: [
      { value: 35, color: Colors.danger, label: '위험 35°C' },
      { value: 30, color: Colors.parent, label: '주의 30°C' },
    ],
  },
  cold: {
    color: FarmColors.causeCold,
    soft: '#E7EAF7',
    series: 'temp',
    thresholds: [
      { value: 10, color: Colors.parent, label: '주의 10°C' },
      { value: 5, color: FarmColors.causeCold, label: '위험 5°C' },
    ],
  },
  humid: {
    color: FarmColors.water,
    soft: FarmColors.humidSoft,
    series: 'humidity',
    thresholds: [{ value: 90, color: FarmColors.water, label: '습도 90%' }],
  },
  dark: { color: FarmColors.light, soft: FarmColors.lightSoft, series: 'temp', thresholds: [] },
};

/** ③ 이벤트 화면: 실제 기록에서 뽑은 위기 구간에 대응하기 */
export default function EventScreen() {
  const router = useRouter();
  const { currentWeek, state, chooseEvent } = useGame();
  const [choiceId, setChoiceId] = useState<string>();

  const event = currentWeek?.event;
  if (!currentWeek || !event) {
    return (
      <GameLayout background={FarmColors.eventBg} footer={<GameButton label="돌아가기" onPress={() => router.back()} />}>
        <AppText style={{ color: Colors.onPrimary }}>이번 주에는 위기가 없어요.</AppText>
      </GameLayout>
    );
  }

  const look = KIND_STYLE[event.kind];
  const choices = getChoices(event);
  const choice = choices.find((c) => c.id === choiceId);
  // 그래프는 위기가 몰린 앞쪽 3일만 보여 줌
  const series = currentWeek[look.series].slice(0, 48 * 3);

  return (
    <GameLayout
      background={FarmColors.eventBg}
      footer={
        <GameButton
          label="이렇게 하기"
          color={Colors.parent}
          textColor={FarmColors.eventBg}
          disabled={!choice}
          onPress={() => {
            if (!choice) return;
            chooseEvent(choice);
            router.back();
          }}
        />
      }>
      <HomeButton light />
      <View style={styles.topRow}>
        <View style={styles.tag}>
          <AppText weight="bold" style={{ color: Colors.onPrimary }}>
            이벤트 · 실제 기록
          </AppText>
        </View>
        <AppText style={{ color: '#E9DFD2' }}>{currentWeek.week}주 차 시작</AppText>
      </View>

      <View style={styles.card}>
        <View style={styles.titleRow}>
          <View style={[styles.iconBox, { backgroundColor: look.soft }]}>
            <EventIcon kind={event.kind} color={look.color} size={40} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText weight="bold" style={[styles.title, { color: look.color === Colors.danger ? '#8E3A1C' : look.color }]}>
              {event.title}
            </AppText>
            <AppText variant="caption">{event.source}</AppText>
          </View>
        </View>
        <View style={styles.chartBox}>
          <TempChart height={150} lines={[{ values: series, color: look.color, width: 3 }]} thresholds={look.thresholds} xLabels={['1일', '2일', '3일']} />
        </View>
        <AppText variant="body" style={{ color: Colors.text, fontSize: 16, lineHeight: 25 }}>
          {event.detail}
        </AppText>
      </View>

      <View style={{ gap: Spacing.md }}>
        {choices.map((c) => {
          const on = c.id === choiceId;
          const noMoney = c.cost > state.budget;
          const tooMuch = c.labor > LABOR_PER_WEEK || noMoney;
          return (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: tooMuch }}
              disabled={tooMuch}
              onPress={() => setChoiceId(c.id)}
              style={[styles.choice, on && styles.choiceOn, tooMuch && { opacity: 0.45 }]}>
              <View style={styles.choiceHead}>
                <AppText weight="bold" style={styles.choiceTitle}>
                  {c.label}
                </AppText>
                <AppText weight="bold" style={{ color: Colors.text }}>
                  노동력 {c.labor}
                  {c.cost ? ` · ${c.cost >= 10_000 ? `${c.cost / 10_000}만원` : `${c.cost.toLocaleString()}원`}` : ''}
                </AppText>
              </View>
              <AppText variant="body" style={{ color: noMoney ? Colors.dangerDark : Colors.textMuted }}>
                {noMoney ? `예산이 모자라요 (남은 예산 ${state.budget.toLocaleString()}원)` : c.summary}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {choice ? (
        <View style={styles.result}>
          <AppText weight="bold" style={{ color: FarmColors.goodText, fontSize: 16 }}>
            결과 · {choice.mitigation >= 0.6 ? '잘 버텼어요' : '피해가 남았어요'}
          </AppText>
          <AppText variant="body" style={{ color: Colors.text, fontSize: 16, lineHeight: 25 }}>
            {choice.result}
          </AppText>
          {choice.dex ? (
            <AppText variant="body" style={{ color: FarmColors.goodText }}>
              농사 도감에 ‘{choice.dex}’이(가) 기록돼요
            </AppText>
          ) : null}
          {/* TODO: 스마트팜 데이터 마트 "비슷한 날 다른 토마토 농가는 이렇게 했다" (기획서 v0.3 2.1) */}
        </View>
      ) : null}
    </GameLayout>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tag: { backgroundColor: Colors.danger, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, borderRadius: 999 },
  card: { backgroundColor: FarmColors.eventCard, borderRadius: 28, padding: Spacing.xl, gap: Spacing.lg },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.lg },
  iconBox: { width: 72, height: 72, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 26, lineHeight: 34 },
  chartBox: { backgroundColor: Colors.surface, borderRadius: 14, padding: Spacing.sm },
  choice: { backgroundColor: FarmColors.eventChoice, borderRadius: 20, padding: Spacing.lg, gap: Spacing.xs, borderWidth: 3, borderColor: 'transparent' },
  choiceOn: { backgroundColor: Colors.surface, borderColor: Colors.parent },
  choiceHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm },
  choiceTitle: { fontSize: 18, color: Colors.text, flexShrink: 1 },
  result: { backgroundColor: FarmColors.goodSoft, borderRadius: 20, padding: Spacing.lg, gap: Spacing.sm },
});
