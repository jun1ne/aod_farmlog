import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { AppText } from '@/components/ui';
import { Colors, FarmColors, Spacing } from '@/constants/theme';
import type { CropSeason, GreenhouseType } from '@/engine';

import { useGame } from './game-store';
import { GreenhouseArt } from './parts/farm-art';
import { GameLayout } from './parts/game-layout';
import { GameButton, SelectCard, sharedStyles } from './parts/widgets';

const GREENHOUSES: { id: GreenhouseType; label: string; desc: string }[] = [
  { id: 'multi', label: '연동온실', desc: '넓은 온실 · 여름 고온 잦음' },
  { id: 'single', label: '단동온실', desc: '작은 온실 · 습도 높음' },
];

const SEASONS: { id: CropSeason; label: string; desc: string }[] = [
  { id: 'spring', label: '봄재배', desc: '3월 정식' },
  { id: 'forcing', label: '촉성재배', desc: '9월 정식' },
];

/** 고를 수 있는 실제 날씨 연도 — 파주 데이터 사용 기간(2023-11-22 ~ 2026-06-30) 기준 */
const YEARS = [2024, 2025];

/** ① 시작 화면: 작물·온실·실제 날씨 연도·작형 고르기 */
export default function StartScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { start, state, finished } = useGame();
  // "처음으로"를 눌러 나왔으면 하던 판을 이어 할 수 있게
  const inProgress = state.week > 1 && !finished;
  const [greenhouse, setGreenhouse] = useState<GreenhouseType>('multi');
  const [season, setSeason] = useState<CropSeason>('spring');
  const [year, setYear] = useState(2024);

  const hero = (
    <View style={styles.hero}>
      <AppText weight="bold" style={styles.logo}>
        팜로그
      </AppText>
      <AppText style={styles.tagline}>진짜 온실 데이터로 한 해 농사 지어보기</AppText>
      <View style={styles.art}>
        <GreenhouseArt width={Math.min(width - 60, 420)} />
      </View>
    </View>
  );

  return (
    <GameLayout
      hero={hero}
      footer={
        <>
          {inProgress ? (
            <GameButton label={`하던 농사 이어서 하기 · ${state.week}주 차`} outline onPress={() => router.push('/play')} />
          ) : null}
          <GameButton
            label={inProgress ? '새로 시작하기' : '농사 시작하기'}
            onPress={() => {
              start({ greenhouse, season, year });
              router.push('/play');
            }}
          />
          <View style={styles.links}>
            <AppText style={styles.link} onPress={() => router.push('/dex')}>
              농사 도감
            </AppText>
            <AppText style={styles.link} onPress={() => router.push('/records')}>
              내 기록
            </AppText>
          </View>
        </>
      }>
      <View style={styles.section}>
        <AppText weight="bold" style={sharedStyles.sectionLabel}>
          무엇을 키울까요?
        </AppText>
        <View style={sharedStyles.row}>
          <SelectCard title="토마토" sub="입문 · 20주" selected />
          <SelectCard title="딸기" sub="3판 깨면 열림" locked />
          <SelectCard title="파프리카" sub="5판 깨면 열림" locked />
        </View>
      </View>

      <View style={styles.section}>
        <AppText weight="bold" style={sharedStyles.sectionLabel}>
          어떤 온실에서?
        </AppText>
        <View style={sharedStyles.row}>
          {GREENHOUSES.map((g) => (
            <SelectCard
              key={g.id}
              title={g.label}
              sub={g.desc}
              selected={greenhouse === g.id}
              onPress={() => setGreenhouse(g.id)}
            />
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <AppText weight="bold" style={sharedStyles.sectionLabel}>
          어느 해의 실제 날씨로?
        </AppText>
        <View style={sharedStyles.row}>
          {YEARS.map((y) => (
            <SelectCard key={y} title={`${y}년`} selected={year === y} filled onPress={() => setYear(y)} />
          ))}
        </View>
        <View style={sharedStyles.row}>
          {SEASONS.map((s) => (
            <SelectCard
              key={s.id}
              title={s.label}
              sub={s.desc}
              selected={season === s.id}
              onPress={() => setSeason(s.id)}
            />
          ))}
        </View>
        <AppText variant="caption">파주시 스마트팜 환경센서 기록을 그대로 재생해요</AppText>
      </View>
    </GameLayout>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: FarmColors.headerGreen,
    alignItems: 'center',
    paddingTop: Spacing.xxl * 2,
    gap: Spacing.sm,
  },
  logo: { fontSize: 56, lineHeight: 72, color: Colors.primaryDark },
  tagline: { fontSize: 16, color: Colors.primary },
  art: { marginTop: Spacing.xl },
  section: { gap: Spacing.md },
  links: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.xl, paddingTop: Spacing.xs },
  link: { color: Colors.primary, textDecorationLine: 'underline', fontSize: 15 },
});
