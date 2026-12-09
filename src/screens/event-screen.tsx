import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { Colors, FarmColors, Spacing } from '@/constants/theme';
import { getChoices, type EventKind } from '@/engine';

import { choiceCost, weekMoney, won } from '@/engine/budget';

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
  const { currentWeek, state, weekMoneyCtx, chooseEvent } = useGame();
  const [choiceId, setChoiceId] = useState<string>();
  // 고르기 → "이렇게 하기"를 눌러야 결과가 보임 (12-03: 카드를 누르자마자 결과가 나오면 답을 미리 보는 셈)
  const [confirmed, setConfirmed] = useState(false);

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
  // 그래프는 위기가 시작한 날부터 3일 (id 끝이 MM-DD면 그 날짜, 아니면 주 첫날부터)
  const m = event.id.match(/(\d{2})-(\d{2})$/);
  const startDay = m
    ? Math.round((Date.parse(`${currentWeek.startDate.slice(0, 4)}-${m[1]}-${m[2]}`) - Date.parse(currentWeek.startDate)) / 86_400_000)
    : 0;
  const from = Math.max(0, Math.min(4, Number.isFinite(startDay) ? startDay : 0));
  const series = currentWeek[look.series].slice(48 * from, 48 * (from + 3));

  return (
    <GameLayout
      background={FarmColors.eventBg}
      footer={
        confirmed ? (
          <GameButton
            label="농장으로 돌아가기"
            color={Colors.parent}
            textColor={FarmColors.eventBg}
            onPress={() => {
              if (!choice) return;
              chooseEvent(choice);
              router.back();
            }}
          />
        ) : (
          <GameButton
            label={choice ? '이 방법으로 대응하기' : '대응 방법을 골라 주세요'}
            color={Colors.parent}
            textColor={FarmColors.eventBg}
            disabled={!choice}
            onPress={() => choice && setConfirmed(true)}
          />
        )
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
          // 이 선택 값(설비는 설치 전이면 설치 몫, 난방은 이번 주 실측 온도로 계산) + 이번 주 기본 경영비가 남은 예산보다 크면 못 고름
          const cost = choiceCost(c, currentWeek, state.installed);
          const need = weekMoneyCtx ? weekMoney(state.installed ?? [], currentWeek, [], c, weekMoneyCtx).spent : cost;
          const noMoney = cost > 0 && need > state.budget;
          const tooMuch = noMoney;
          return (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: tooMuch }}
              disabled={tooMuch || confirmed}
              onPress={() => setChoiceId(c.id)}
              style={[styles.choice, on && styles.choiceOn, (tooMuch || (confirmed && !on)) && { opacity: 0.45 }]}>
              <View style={styles.choiceHead}>
                <AppText weight="bold" style={styles.choiceTitle}>
                  {c.label}
                </AppText>
                <AppText weight="bold" style={{ color: Colors.text }}>
                  노동력 {c.labor}
                  {` · ${cost ? won(cost) : '0원'}`}
                </AppText>
              </View>
              <AppText variant="body" style={{ color: noMoney ? Colors.dangerDark : Colors.textMuted }}>
                {noMoney ? `예산이 모자라요 (필요 ${won(need)} / 남은 예산 ${won(state.budget)})` : c.summary}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {choice && confirmed ? (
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
