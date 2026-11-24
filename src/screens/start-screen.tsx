import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Chip, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { CropSeason, GreenhouseType } from '@/engine';

import { useGame } from './game-store';

const GREENHOUSES: { id: GreenhouseType; label: string; desc: string }[] = [
  { id: 'multi', label: '연동온실', desc: '여름 고온이 잦아요' },
  { id: 'single', label: '단동온실', desc: '습도가 높아요' },
];

const SEASONS: { id: CropSeason; label: string }[] = [
  { id: 'spring', label: '봄재배 (3월 정식)' },
  { id: 'forcing', label: '촉성재배 (9월 정식)' },
];

const YEARS = [2024, 2025];

/** ① 시작 화면: 작물·온실·실제 날씨 연도·작형 고르기 */
export default function StartScreen() {
  const router = useRouter();
  const { start } = useGame();
  const [greenhouse, setGreenhouse] = useState<GreenhouseType>('multi');
  const [season, setSeason] = useState<CropSeason>('spring');
  const [year, setYear] = useState(2025);

  return (
    <Screen
      withTabs={false}
      eyebrow="팜로그"
      title="실제 온실로 키우는 토마토"
      subtitle="파주시 스마트팜 온실의 실측 기록으로 한 작기를 겪어 봐요">
      <Card>
        <AppText variant="section">작물</AppText>
        <View style={styles.row}>
          <Chip label="토마토" selected look="solid" />
          <Chip label="딸기 (잠금)" disabled />
          <Chip label="파프리카 (잠금)" disabled />
        </View>
      </Card>

      <Card>
        <AppText variant="section">온실</AppText>
        <View style={styles.row}>
          {GREENHOUSES.map((g) => (
            <Chip key={g.id} label={g.label} selected={greenhouse === g.id} onPress={() => setGreenhouse(g.id)} />
          ))}
        </View>
        <AppText variant="caption">{GREENHOUSES.find((g) => g.id === greenhouse)?.desc}</AppText>
      </Card>

      <Card>
        <AppText variant="section">실제 날씨 연도</AppText>
        <View style={styles.row}>
          {YEARS.map((y) => (
            <Chip key={y} label={`${y}년`} selected={year === y} onPress={() => setYear(y)} />
          ))}
        </View>
        <AppText variant="section">작형</AppText>
        <View style={styles.row}>
          {SEASONS.map((s) => (
            <Chip key={s.id} label={s.label} selected={season === s.id} onPress={() => setSeason(s.id)} />
          ))}
        </View>
      </Card>

      <Button
        label="농사 시작"
        large
        onPress={() => {
          start({ greenhouse, season, year });
          router.push('/play');
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
});
