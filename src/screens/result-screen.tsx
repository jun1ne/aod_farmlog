import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { Colors, FarmColors, Spacing } from '@/constants/theme';
import { findDexCard } from '@/data/dex-cards';
import { summarize } from '@/engine';

import { useGame } from './game-store';
import { GameLayout } from './parts/game-layout';
import { GameButton, HomeButton } from './parts/widgets';

const GREENHOUSE_LABEL = { multi: '연동온실', single: '단동온실' } as const;
const CAUSE_COLOR = {
  heat: FarmColors.causeHeat,
  cold: FarmColors.causeCold,
  humid: FarmColors.causeHumid,
  dark: FarmColors.light,
  water: FarmColors.causeWater,
} as const;

/** ④ 결과 화면: 등급·수확률·주차별 원인 분석·얻은 지식·교육 연결 */
export default function ResultScreen() {
  const router = useRouter();
  const { state, settings, start, lastResult } = useGame();
  const [tab, setTab] = useState<'cause' | 'lesson'>('cause');
  const summary = summarize(state);

  const hero = (
    <View style={styles.hero}>
      <HomeButton light />
      <AppText style={{ color: '#D9E8CF' }}>
        토마토 · {GREENHOUSE_LABEL[settings.greenhouse]} · {settings.year}년 실제 날씨
      </AppText>
      <View style={styles.heroRow}>
        <View style={{ flex: 1, gap: Spacing.xs }}>
          <AppText weight="bold" style={styles.done}>
            수확 완료!
          </AppText>
          <AppText style={{ color: Colors.onPrimary, fontSize: 17 }}>
            목표의 <AppText weight="bold" style={{ color: Colors.onPrimary, fontSize: 17 }}>{summary.harvestPct}%</AppText> 수확 · 상품 비율 {summary.qualityPct}%
          </AppText>
        </View>
        <View style={styles.grade}>
          <AppText weight="bold" style={styles.gradeText}>
            {summary.grade}
          </AppText>
          <AppText weight="bold" style={{ color: FarmColors.gradeText, fontSize: 12 }}>
            등급
          </AppText>
        </View>
      </View>
      {lastResult ? (
        <Pressable onPress={() => router.push('/records')} accessibilityRole="link" style={[styles.record, lastResult.isNewBest && { backgroundColor: FarmColors.grade }]}>
          <AppText weight="bold" style={{ color: lastResult.isNewBest ? FarmColors.gradeText : Colors.onPrimary, fontSize: 15 }}>
            {lastResult.isNewBest
              ? lastResult.previous
                ? `🏆 새 최고 기록! 지난 최고 ${lastResult.previous.grade} → 이번 ${summary.grade}`
                : '🏆 이 조합 첫 기록이에요!'
              : `이 조합 최고 기록은 ${lastResult.previous?.grade ?? '-'} · 수확 ${lastResult.previous?.harvestPct ?? '-'}%`}
          </AppText>
          <AppText style={{ color: lastResult.isNewBest ? FarmColors.gradeText : Colors.onPrimary, fontSize: 13 }}>내 기록 ›</AppText>
        </Pressable>
      ) : null}
      <View style={styles.tiles}>
        <Tile label="남은 예산" value={`${Math.round(summary.budgetLeft / 10_000)}만원`} />
        <Tile label="위기 대응" value={`${summary.crisisHandled} / ${summary.crisisTotal}`} />
        <Tile label="새 도감" value={`${summary.lessons.length}장`} />
      </View>
    </View>
  );

  return (
    <GameLayout
      hero={hero}
      footer={
        <View style={styles.buttons}>
          <View style={{ flex: 1 }}>
            <GameButton
              label="같은 해로 재도전"
              outline
              onPress={() => {
                start(settings);
                router.replace('/play');
              }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <GameButton label="다른 해 도전" onPress={() => router.dismissTo('/')} />
          </View>
        </View>
      }>
      <View style={styles.tabs}>
        <TabButton label="원인 분석" on={tab === 'cause'} onPress={() => setTab('cause')} />
        <TabButton label="얻은 지식" on={tab === 'lesson'} onPress={() => setTab('lesson')} />
      </View>

      {tab === 'cause' ? (
        <View style={{ gap: Spacing.md }}>
          <AppText variant="body" style={{ color: Colors.textMuted }}>
            수확이 줄어든 이유를 주차별로 봤어요
          </AppText>
          {summary.losses.length === 0 ? (
            <AppText variant="body">큰 손해 없이 한 작기를 넘겼어요!</AppText>
          ) : (
            summary.losses.map((l, i) => (
              <View key={`${l.week}-${i}`} style={styles.cause}>
                <View style={[styles.weekBadge, { backgroundColor: CAUSE_COLOR[l.kind] }]}>
                  <AppText weight="bold" style={{ color: Colors.onPrimary }}>
                    {l.week}주
                  </AppText>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={styles.causeHead}>
                    <AppText weight="bold" style={{ fontSize: 17, color: Colors.text }}>
                      {l.title}
                    </AppText>
                    <AppText weight="bold" style={{ fontSize: 16, color: Colors.dangerDark }}>
                      −{l.lossPct}%
                    </AppText>
                  </View>
                  <AppText variant="body">{l.detail}</AppText>
                </View>
              </View>
            ))
          )}
          <AppText variant="caption">
            사용한 예산 {summary.budgetUsed.toLocaleString()}원 · 예상 매출(KAMIS 시세 기준)은 연결 예정
          </AppText>
        </View>
      ) : (
        <View style={{ gap: Spacing.md }}>
          {summary.lessons.length === 0 ? (
            <AppText variant="body">이번 판에는 새로 얻은 지식이 없어요.</AppText>
          ) : (
            summary.lessons.map((lesson) => (
              <View key={lesson} style={styles.lesson}>
                <AppText weight="bold" style={{ fontSize: 16, color: Colors.text }}>
                  📖 {lesson}
                </AppText>
                {findDexCard(lesson) ? <AppText variant="body">{findDexCard(lesson)?.short}</AppText> : null}
              </View>
            ))
          )}
          <AppText style={styles.link} onPress={() => router.push('/dex')}>
            농사 도감에서 자세히 보기
          </AppText>
        </View>
      )}

      <View style={styles.learn}>
        <AppText weight="bold" style={{ fontSize: 16, color: Colors.text }}>
          진짜로 배워보기
        </AppText>
        {/* TODO: 군산시 농업기술센터 행사일정·농촌체험농장 데이터로 연결 (예시) */}
        <AppText style={styles.link}>군산시 농업기술센터 교육 일정 보기</AppText>
        <AppText style={styles.link}>가까운 농촌체험농장 찾기</AppText>
      </View>
    </GameLayout>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.tile}>
      <AppText variant="caption" style={{ color: '#D9E8CF' }}>
        {label}
      </AppText>
      <AppText weight="bold" style={{ color: Colors.onPrimary, fontSize: 20 }}>
        {value}
      </AppText>
    </View>
  );
}

function TabButton({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.tab, on ? styles.tabOn : styles.tabOff]}>
      <AppText weight="bold" style={{ fontSize: 16, color: on ? Colors.onPrimary : Colors.text }}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xl,
    gap: Spacing.lg,
  },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  done: { fontSize: 40, lineHeight: 52, color: Colors.onPrimary },
  grade: {
    width: 96,
    height: 96,
    borderRadius: 24,
    backgroundColor: FarmColors.grade,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradeText: { fontSize: 38, lineHeight: 46, color: FarmColors.gradeText },
  tiles: { flexDirection: 'row', gap: Spacing.sm },
  record: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: 12,
    backgroundColor: FarmColors.resultTile,
  },
  tile: {
    flex: 1,
    backgroundColor: FarmColors.resultTile,
    borderRadius: 14,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    gap: 2,
  },
  tabs: { flexDirection: 'row', gap: Spacing.sm },
  tab: { flex: 1, minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: '#1F2A1F' },
  tabOff: { backgroundColor: Colors.surface, borderWidth: 2, borderColor: Colors.border },
  cause: {
    flexDirection: 'row',
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  weekBadge: { width: 56, height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  causeHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  lesson: { gap: Spacing.xs, padding: Spacing.lg, borderRadius: 16, backgroundColor: Colors.surface, borderWidth: 2, borderColor: Colors.border },
  learn: {
    padding: Spacing.lg,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#EED9A8',
    backgroundColor: Colors.parentSoft,
    gap: Spacing.sm,
  },
  link: { color: Colors.primary, textDecorationLine: 'underline', fontSize: 16 },
  buttons: { flexDirection: 'row', gap: Spacing.md },
});
