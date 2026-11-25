import { AppText, Card, Screen } from '@/components/ui';

/** 내 기록 (뼈대). TODO: 연도 × 작형 × 온실 조합별 최고 등급을 기기에 저장해 보여 주기 */
export default function RecordsScreen() {
  return (
    <Screen withTabs={false} title="내 기록" subtitle="조합마다 가장 좋았던 결과가 남아요">
      <Card>
        <AppText variant="body">아직 저장된 기록이 없어요. 한 판을 끝내면 여기에 쌓일 예정이에요.</AppText>
      </Card>
    </Screen>
  );
}
