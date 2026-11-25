import { AppText, Card, Screen } from '@/components/ui';
import { SAMPLE_WEEKS } from '@/data/sample-weeks';

import { useGame } from './game-store';

/** 농사 도감 (뼈대). TODO: 판이 끝나도 남도록 기기 저장, 병해 잎 사진(AI허브) 붙이기 */
export default function DexScreen() {
  const { state } = useGame();
  const all = Array.from(
    new Set(SAMPLE_WEEKS.flatMap((w) => w.event?.choices.map((c) => c.dex).filter((d): d is string => !!d) ?? [])),
  );

  return (
    <Screen withTabs={false} title="농사 도감" subtitle="위기를 겪으며 알게 된 것들이 모여요">
      {all.map((name) => {
        const got = state.dex.includes(name);
        return (
          <Card key={name} compact>
            <AppText variant="cardTitle" style={!got ? { opacity: 0.35 } : undefined}>
              {got ? `📖 ${name}` : '🔒 아직 모르는 카드'}
            </AppText>
          </Card>
        );
      })}
      <AppText variant="caption">지금은 이번 판에서 얻은 카드만 보여요. 기기 저장은 준비 중이에요.</AppText>
    </Screen>
  );
}
