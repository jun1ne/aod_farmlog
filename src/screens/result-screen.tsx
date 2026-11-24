import { useRouter } from 'expo-router';

import { AppText, Button, Card, Divider, Screen } from '@/components/ui';
import { START_BUDGET } from '@/engine';

import { useGame } from './game-store';

/** ④ 결과 화면: 등급·수확량·예상 매출·주차별 원인 분석·교육 연결 */
export default function ResultScreen() {
  const router = useRouter();
  const { state, settings, start } = useGame();

  // TODO(박서우): 등급·수확량·KAMIS 시세 매출 계산(기획서 7장)을 엔진 함수로
  const spent = START_BUDGET - state.budget;
  const hardWeeks = state.log.filter((l) => l.hotHours > 10 || l.coldHours > 10);

  return (
    <Screen withTabs={false} eyebrow="수확 결과" title="이번 작기 결과">
      <Card raised>
        <AppText variant="display">등급 계산 전</AppText>
        <AppText variant="body">
          성장 점수 {Math.round(state.growth)} · 착과율 {Math.round(state.fruitSet * 100)}% · 활력{' '}
          {Math.round(state.vitality)}
        </AppText>
        <AppText variant="body">사용한 예산 {spent.toLocaleString()}원</AppText>
      </Card>

      <Card>
        <AppText variant="section">힘들었던 주</AppText>
        {hardWeeks.length === 0 ? <AppText variant="caption">무난하게 넘겼어요</AppText> : null}
        {hardWeeks.map((l) => (
          <AppText key={l.week} variant="body">
            {l.week}주차: {l.note} (30°C 넘은 시간 {l.hotHours}시간, 10°C 아래 {l.coldHours}시간)
          </AppText>
        ))}
      </Card>

      <Card>
        <AppText variant="section">실제로 배워 보기</AppText>
        {/* TODO(최준원): 농업기술센터 교육·농촌체험농장 연결 카드 (군산시 데이터 예시) */}
        <AppText variant="caption">교육·체험 연결 카드 자리</AppText>
      </Card>

      <Divider />
      <Button
        label="같은 조건으로 다시 하기"
        onPress={() => {
          start(settings);
          router.replace('/play');
        }}
      />
      <Button label="처음으로" variant="outline" onPress={() => router.dismissTo('/')} />
    </Screen>
  );
}
