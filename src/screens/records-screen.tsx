import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Screen } from '@/components/ui';
import { Colors, FarmColors, Spacing } from '@/constants/theme';
import type { GameSettings } from '@/engine';

import { useGame } from './game-store';
import { ConfirmDialog } from './parts/confirm-dialog';
import { HomeButton } from './parts/widgets';
import { allCombos, comboKey, GREENHOUSE_LABEL, SEASON_LABEL, YEARS } from './game-options';
import type { GameRecord } from './records';

/** 내 기록: 연도 × 작형 × 온실 조합마다 가장 좋았던 결과. 칸을 누르면 그 조합으로 새 판 시작 */
export default function RecordsScreen() {
  const router = useRouter();
  const { records, start, state, finished } = useGame();
  const inProgress = state.week > 1 && !finished;
  const combos = allCombos();
  const played = combos.filter((c) => records[comboKey(c)]).length;

  // 하던 판이 있으면 먼저 물어봄
  const [pending, setPending] = useState<GameSettings>();

  const play = (combo: GameSettings) => {
    setPending(undefined);
    start(combo);
    router.push('/play');
  };

  return (
    <Screen withTabs={false}>
      <HomeButton />
      <AppText variant="title" accessibilityRole="header" style={{ fontSize: 26, lineHeight: 34 }}>
        내 기록
      </AppText>
      <View style={styles.summary}>
        <View style={styles.summaryHead}>
          <AppText weight="bold" style={{ fontSize: 17, color: Colors.text }}>
            도전한 조합
          </AppText>
          <AppText weight="bold" style={{ fontSize: 17, color: Colors.primary }}>
            {played} / {combos.length}
          </AppText>
        </View>
        <AppText variant="caption">
          같은 토마토도 해마다, 온실마다 겪는 날씨가 달라요. 칸을 누르면 그 조건으로 바로 새 판을 시작해요.
        </AppText>
        {inProgress ? (
          <AppText variant="tiny" style={{ color: Colors.parentDark }}>
            하던 판({state.week}주 차)이 있어요. 칸을 누르면 새로 시작할지 먼저 물어봐요.
          </AppText>
        ) : null}
      </View>

      {YEARS.map((year) => (
        <View key={year} style={styles.section}>
          <AppText weight="bold" style={styles.sectionLabel}>
            {year}년 실제 날씨
          </AppText>
          <View style={styles.grid}>
            {combos
              .filter((c) => c.year === year)
              .map((combo) => (
                <RecordCell key={comboKey(combo)} combo={combo} record={records[comboKey(combo)]} onPress={() => (inProgress ? setPending(combo) : play(combo))} />
              ))}
          </View>
        </View>
      ))}

      <AppText variant="tiny">기록은 이 휴대폰에만 저장돼요. 앱을 지우면 함께 사라져요.</AppText>

      <ConfirmDialog
        visible={!!pending}
        title="새로 시작할까요?"
        message={
          pending
            ? `${pending.year}년 ${SEASON_LABEL[pending.season]} · ${GREENHOUSE_LABEL[pending.greenhouse]}로 새 판을 시작해요. 하던 농사(${state.week}주 차)는 사라져요.`
            : undefined
        }
        confirmLabel="새로 시작"
        danger
        onConfirm={() => pending && play(pending)}
        onCancel={() => setPending(undefined)}
      />
    </Screen>
  );
}

function RecordCell({ combo, record, onPress }: { combo: GameSettings; record?: GameRecord; onPress: () => void }) {
  const title = `${SEASON_LABEL[combo.season]} · ${GREENHOUSE_LABEL[combo.greenhouse]}`;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        record
          ? `${combo.year}년 ${title}. 최고 ${record.best.grade}등급, 수확 ${record.best.harvestPct}%. 눌러서 다시 도전`
          : `${combo.year}년 ${title}. 아직 도전 안 함. 눌러서 시작`
      }
      style={({ pressed }) => [styles.cell, !record && styles.cellEmpty, pressed && { transform: [{ scale: 0.97 }] }]}>
      <AppText weight="bold" style={styles.cellTitle} numberOfLines={1}>
        {title}
      </AppText>
      {record ? (
        <>
          <View style={styles.gradeRow}>
            <View style={styles.grade}>
              <AppText weight="bold" style={styles.gradeText}>
                {record.best.grade}
              </AppText>
            </View>
            <View style={{ flex: 1 }}>
              <AppText weight="bold" style={{ fontSize: 15, color: Colors.text }}>
                수확 {record.best.harvestPct}%
              </AppText>
              <AppText variant="caption">
                위기 {record.best.crisisHandled}/{record.best.crisisTotal}
              </AppText>
            </View>
          </View>
          <AppText variant="tiny">
            {record.plays}번 도전 · {record.best.date.slice(5).replace('-', '/')} 최고 기록
          </AppText>
        </>
      ) : (
        <>
          <View style={styles.emptyMark}>
            <AppText weight="bold" style={{ fontSize: 20, color: Colors.textSecondary }}>
              –
            </AppText>
          </View>
          <AppText variant="caption">아직 도전 안 함</AppText>
        </>
      )}
      <AppText weight="bold" style={{ fontSize: 13, color: Colors.primary }}>
        {record ? '다시 도전 ›' : '도전하기 ›'}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  summary: { padding: Spacing.lg, borderRadius: 20, backgroundColor: FarmColors.headerGreen, gap: Spacing.sm },
  summaryHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  section: { gap: Spacing.sm, marginTop: Spacing.sm },
  sectionLabel: { fontSize: 15, color: Colors.primaryDark },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },
  cell: {
    flexBasis: '47%',
    flexGrow: 1,
    maxWidth: '50%',
    padding: Spacing.md,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: Spacing.sm,
  },
  cellEmpty: { borderStyle: 'dashed', borderColor: Colors.borderStrong, backgroundColor: '#F8F5EC' },
  cellTitle: { fontSize: 14, color: Colors.text },
  gradeRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  grade: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: FarmColors.grade,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradeText: { fontSize: 20, lineHeight: 26, color: FarmColors.gradeText },
  emptyMark: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
