import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { AppText } from '@/components/ui';
import { Colors, FarmColors, Spacing } from '@/constants/theme';
import { loadWeeks } from '@/data';
import { computeCalendar, difficultyStars, type CropSeason, type GreenhouseType } from '@/engine';

import { useGame } from './game-store';
import { ConfirmDialog } from './parts/confirm-dialog';
import { GREENHOUSES, SEASONS, YEARS } from './game-options';
import { GreenhouseArt } from './parts/farm-art';
import { GameLayout } from './parts/game-layout';
import { GameButton, SelectCard, sharedStyles } from './parts/widgets';

/** ① 시작 화면: 작물·온실·실제 날씨 연도·작형 고르기 */
export default function StartScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { start, state, finished } = useGame();
  // "처음으로"를 눌러 나왔으면 하던 판을 이어 할 수 있게
  const inProgress = state.week > 1 && !finished;
  const [greenhouse, setGreenhouse] = useState<GreenhouseType>('multi');
  const [season, setSeason] = useState<CropSeason>('spring');
  const [year, setYear] = useState(YEARS[YEARS.length - 1]);
  const [confirmNew, setConfirmNew] = useState(false);
  // 작형 옆 주 수 = 고른 온실·작형의 생육 달력 길이 (예: "3월 16일 정식 (14주)"). 토마토 카드에 두면 작물 정보처럼 보여서 작형으로 옮김 (12-07 서우님 의견)
  const weeksOf = (s: CropSeason) => {
    const settings = { greenhouse, season: s, year };
    return computeCalendar(loadWeeks(settings), settings).totalWeeks;
  };
  // 난이도 ★1~3 (12-09): 모범 대응을 해도 상품 수확이 얼마나 나오는 조합인지. 판마다 한 번만 계산해 둠 (engine grade.ts)
  const starsOf = (s: CropSeason) => {
    const settings = { greenhouse, season: s, year };
    const all = loadWeeks(settings);
    return difficultyStars(all.slice(0, computeCalendar(all, settings).totalWeeks), settings);
  };

  const startNew = () => {
    setConfirmNew(false);
    start({ greenhouse, season, year });
    router.push('/play');
  };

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
            onPress={() => (inProgress ? setConfirmNew(true) : startNew())}
          />
          <ConfirmDialog
            visible={confirmNew}
            title="새로 시작할까요?"
            message={`하던 농사(${state.week}주 차)는 사라지고 다시 1주 차부터 시작해요. 모은 도감 카드와 기록은 그대로 남아요.`}
            confirmLabel="새로 시작"
            danger
            onConfirm={startNew}
            onCancel={() => setConfirmNew(false)}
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
          <SelectCard title="토마토" selected />
          <SelectCard title="딸기" sub="잠금" locked />
          <SelectCard title="파프리카" sub="잠금" locked />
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
              sub={`${s.desc} (${weeksOf(s.id)}주)`}
              footer={<DifficultyStars n={starsOf(s.id)} />}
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
  stars: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 2 },
  star: { fontSize: 16, lineHeight: 20 }, // 난이도 별 크기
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

/** 난이도 별 (노란 별 = 어려움 정도, 빈 별은 회색) */
function DifficultyStars({ n }: { n: number }) {
  return (
    <View style={styles.stars} accessibilityLabel={`난이도 별 ${n}개 (3개가 가장 어려움)`}>
      <AppText variant="caption">난이도</AppText>
      {[0, 1, 2].map((i) => (
        <AppText key={i} style={[styles.star, { color: i < n ? FarmColors.grade : Colors.surfaceMuted }]}>
          ★
        </AppText>
      ))}
    </View>
  );
}
