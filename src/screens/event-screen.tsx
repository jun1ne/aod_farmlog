import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { AppText, Button, Card, Chip, Screen } from '@/components/ui';
import type { CardId } from '@/engine';

import { useGame } from './game-store';

/** ③ 이벤트 화면: 실제 기록에서 뽑은 위기 구간에 대응하기 */
export default function EventScreen() {
  const router = useRouter();
  const { cards } = useLocalSearchParams<{ cards?: string }>();
  const { currentWeek, weeks, playWeek } = useGame();
  const [choiceId, setChoiceId] = useState<string>();

  const event = currentWeek?.event;
  if (!currentWeek || !event) {
    return (
      <Screen withTabs={false} title="이벤트가 없어요">
        <Button label="돌아가기" onPress={() => router.back()} />
      </Screen>
    );
  }

  const choice = event.choices.find((c) => c.id === choiceId);
  const chosenCards = (cards ? cards.split(',') : []).filter(Boolean) as CardId[];

  return (
    <Screen withTabs={false} eyebrow={`${currentWeek.week}주차 실제 기록`} title={`⚠ ${event.title}`}>
      <Card>
        <AppText variant="body">{event.detail}</AppText>
        {/* TODO(최준원): 실제 온도 그래프 + 위험·주의선 */}
      </Card>

      <Card>
        <AppText variant="section">어떻게 할까요?</AppText>
        {event.choices.map((c) => (
          <Chip
            key={c.id}
            label={`${c.label} (${c.cost.toLocaleString()}원)`}
            selected={choiceId === c.id}
            onPress={() => setChoiceId(c.id)}
          />
        ))}
        {choice ? <AppText variant="caption">{choice.summary}</AppText> : null}
      </Card>

      <Button
        label="이렇게 대응하기"
        large
        disabled={!choice}
        onPress={() => {
          if (!choice) return;
          playWeek(chosenCards, choice);
          if (currentWeek.week === weeks.length) router.replace('/result');
          else router.back();
        }}
      />
    </Screen>
  );
}
