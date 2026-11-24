import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Chip, Screen } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { ACTION_CARDS, CARD_ORDER, LABOR_PER_WEEK, type CardId } from '@/engine';

import { useGame } from './game-store';

function stats(values: (number | null)[]) {
  const nums = values.filter((v): v is number => v !== null);
  if (nums.length === 0) return null;
  const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
  return { min: Math.min(...nums), max: Math.max(...nums), avg };
}

/** ② 플레이 화면: 이번 주 온실 상태 보고 할 일 카드 고르기 */
export default function PlayScreen() {
  const router = useRouter();
  const { state, weeks, currentWeek, playWeek } = useGame();
  const [chosen, setChosen] = useState<CardId[]>([]);

  if (!currentWeek) {
    return (
      <Screen withTabs={false} title="수확 끝!">
        <Button label="결과 보기" onPress={() => router.replace('/result')} />
      </Screen>
    );
  }

  const usedLabor = chosen.reduce((sum, id) => sum + ACTION_CARDS[id].labor, 0);
  const temp = stats(currentWeek.temp);
  const isLastWeek = currentWeek.week === weeks.length;

  const toggle = (id: CardId) =>
    setChosen((prev) =>
      prev.includes(id)
        ? prev.filter((c) => c !== id)
        : usedLabor + ACTION_CARDS[id].labor <= LABOR_PER_WEEK
          ? [...prev, id]
          : prev,
    );

  const next = () => {
    if (currentWeek.event) {
      router.push({ pathname: '/event', params: { cards: chosen.join(',') } });
    } else {
      playWeek(chosen);
      if (isLastWeek) router.replace('/result');
    }
    setChosen([]);
  };

  return (
    <Screen
      withTabs={false}
      eyebrow={`${currentWeek.week}주차 / ${weeks.length}주 · ${currentWeek.startDate}`}
      title="이번 주 온실">
      <Card>
        <View style={styles.between}>
          <AppText variant="label">예산</AppText>
          <AppText variant="cardTitle">{state.budget.toLocaleString()}원</AppText>
        </View>
        <View style={styles.between}>
          <AppText variant="label">노동력</AppText>
          <AppText variant="cardTitle">
            {LABOR_PER_WEEK - usedLabor} / {LABOR_PER_WEEK}칸
          </AppText>
        </View>
      </Card>

      <Card>
        <AppText variant="section">온실 안 온도 (실측 재생)</AppText>
        {/* TODO(최준원): "실제 + 내 선택" 두 선 그래프로 바꾸기 */}
        <View style={styles.graphBox}>
          <AppText variant="caption">그래프 자리</AppText>
        </View>
        {temp ? (
          <AppText variant="body">
            최저 {temp.min.toFixed(1)}°C · 평균 {temp.avg.toFixed(1)}°C · 최고 {temp.max.toFixed(1)}°C
          </AppText>
        ) : (
          <AppText variant="caption">이번 주는 센서 기록이 없어요</AppText>
        )}
      </Card>

      <Card>
        <AppText variant="section">작물 상태</AppText>
        <AppText variant="body">
          활력 {Math.round(state.vitality)} · 착과율 {Math.round(state.fruitSet * 100)}% · 병해 위험{' '}
          {Math.round(state.diseaseRisk)}
        </AppText>
      </Card>

      <Card>
        <AppText variant="section">이번 주 할 일 (노동력 {LABOR_PER_WEEK}칸 안에서)</AppText>
        <View style={styles.row}>
          {CARD_ORDER.map((id) => (
            <Chip key={id} label={ACTION_CARDS[id].label} selected={chosen.includes(id)} onPress={() => toggle(id)} />
          ))}
        </View>
        {chosen.map((id) => (
          <AppText key={id} variant="caption">
            · {ACTION_CARDS[id].label}: {ACTION_CARDS[id].effect}
          </AppText>
        ))}
      </Card>

      <Button
        label={currentWeek.event ? `⚠ ${currentWeek.event.title} — 대응하기` : '이번 주 진행'}
        large
        onPress={next}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  graphBox: {
    height: 120,
    borderRadius: 12,
    backgroundColor: Colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
