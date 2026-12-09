import { useRouter } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { Colors, FarmColors, Spacing } from '@/constants/theme';
import { findDexCard } from '@/data/dex-cards';
import { START_BUDGET, summarize } from '@/engine';

import { useGame } from './game-store';
import { EduSection } from './parts/edu-section';
import { GameLayout } from './parts/game-layout';
import { VerifyButton } from './parts/verify-button';
import { GameButton, HomeButton } from './parts/widgets';
import { buildLedger, compareWithFarmer, type FarmerCompare } from './result-compare';

const GREENHOUSE_LABEL = { multi: '연동온실', single: '단동온실' } as const;
const CAUSE_COLOR = {
  heat: FarmColors.causeHeat,
  cold: FarmColors.causeCold,
  humid: FarmColors.causeHumid,
  dark: FarmColors.light,
  water: FarmColors.causeWater,
  pest: FarmColors.disease,
} as const;

/** 전국 단위 교육·귀농 안내 (기획서 9: 교육 연결 = 행사일정·체험마을 데이터 + 전국 안내 링크) */
const EDU_LINKS = [
  { title: '농업교육포털', desc: '농업·스마트팜 교육 과정 찾기', url: 'https://agriedu.net/' },
  { title: '그린대로', desc: '귀농귀촌 교육·정책 안내', url: 'https://www.greendaero.go.kr/' },
];

type Tab = 'cause' | 'ledger' | 'lesson';

/** ④ 결과 화면: 등급·수확률·기본 온실과 비교·원인 분석·농사 장부·얻은 지식·교육 연결 */
export default function ResultScreen() {
  const router = useRouter();
  const { state, settings, weeks, start, lastResult } = useGame();
  const [tab, setTab] = useState<Tab>('cause');
  const summary = useMemo(() => summarize(state), [state]);
  const compare = useMemo(() => compareWithFarmer(state, weeks, settings), [state, weeks, settings]);
  const ledger = useMemo(() => buildLedger(state, weeks), [state, weeks]);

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
            상품 수확 <AppText weight="bold" style={{ color: Colors.onPrimary, fontSize: 17 }}>{summary.premiumHarvestPct}%</AppText> · 수확 {summary.harvestPct}% · 상품 비율 {summary.qualityPct}%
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
        <Pressable
          onPress={() => router.push('/records')}
          accessibilityRole="link"
          style={[styles.record, lastResult.isNewBest && { backgroundColor: FarmColors.grade }]}>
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
        <Tile label="남은 예산" value={won(summary.budgetLeft)} />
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
      {/* ⚠ 개발용(웹): 이 판을 검증 도구로 보내 엑셀 열기 — 배포 빌드(__DEV__ false)·휴대폰에서는 안 보임 */}
      {__DEV__ && Platform.OS === 'web' ? <VerifyButton settings={settings} state={state} summary={summary} /> : null}
      <FarmerComparePanel compare={compare} />

      <View style={styles.tabs}>
        <TabButton label="원인 분석" on={tab === 'cause'} onPress={() => setTab('cause')} />
        <TabButton label="농사 장부" on={tab === 'ledger'} onPress={() => setTab('ledger')} />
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
                <View style={styles.weekCol}>
                  <WeekNo week={l.week} size={26} color={CAUSE_COLOR[l.kind]} />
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
        </View>
      ) : tab === 'ledger' ? (
        <View style={styles.ledger}>
          <LedgerRow label="예상 매출" value="시세 연결 준비 중" note="KAMIS 토마토 시세 기준 추정 (인증키를 받으면 연결)" muted />
          <View style={styles.divider} />
          <LedgerRow label="시작 예산" value={won(START_BUDGET)} />
          {ledger.length === 0 ? (
            <AppText variant="caption">돈이 드는 일을 하지 않았어요.</AppText>
          ) : (
            ledger.map((line) => (
              <LedgerRow
                key={line.label}
                label={line.kind === 'card' ? `${line.label} ×${line.count}` : line.label}
                value={`−${won(line.total)}`}
                minus
              />
            ))
          )}
          <View style={styles.divider} />
          <LedgerRow label="쓴 돈 합계" value={`−${won(summary.budgetUsed)}`} minus bold />
          <LedgerRow label="남은 예산" value={won(summary.budgetLeft)} bold />
          <AppText variant="tiny">비용은 게임 설정값이에요. 실제 자재·연료 가격과 다를 수 있어요.</AppText>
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
        <AppText variant="body">게임에서 겪은 일을 실제 교육으로 이어 가 보세요.</AppText>
        {EDU_LINKS.map((link) => (
          <Pressable
            key={link.url}
            accessibilityRole="link"
            onPress={() => openBrowserAsync(link.url).catch(() => {})}
            style={({ pressed }) => [styles.eduLink, pressed && { opacity: 0.7 }]}>
            <View style={{ flex: 1 }}>
              <AppText weight="bold" style={{ fontSize: 16, color: Colors.primary }}>
                {link.title}
              </AppText>
              <AppText variant="caption">{link.desc}</AppText>
            </View>
            <AppText weight="bold" style={{ fontSize: 18, color: Colors.primary }}>
              ›
            </AppText>
          </Pressable>
        ))}
        <EduSection />
      </View>
    </GameLayout>
  );
}

/** 주차 표시: 상자 없이 위기 색 숫자 크게 + 회색 "주 차" 작게 (예: 15 / 주 차) */
function WeekNo({ week, size, color }: { week: number; size: number; color: string }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <AppText weight="bold" style={{ color, fontSize: size, lineHeight: Math.round(size * 1.15) }}>
        {week}
      </AppText>
      <AppText style={{ color: Colors.textMuted, fontSize: Math.max(10, Math.round(size * 0.42)), lineHeight: Math.round(size * 0.65) }}>
        주 차
      </AppText>
    </View>
  );
}

function won(n: number) {
  return n >= 10_000 ? `${(n / 10_000).toLocaleString(undefined, { maximumFractionDigits: 1 })}만원` : `${n.toLocaleString()}원`;
}

/** 아무것도 안 했을 때(파주 실측 그대로, 카드·위기 대응 없음) vs 내 온실(내 선택 더함) — 12-09 기본 관리 비교를 바꿈 */
function FarmerComparePanel({ compare }: { compare: FarmerCompare }) {
  const { farmer, mine, crises } = compare;
  const diff = mine.premiumHarvestPct - farmer.premiumHarvestPct;
  const headline =
    diff > 0
      ? `내 관리로 상품 수확이 ${diff}%p 늘었어요`
      : diff < 0
        ? `아무것도 안 했을 때보다 상품 수확이 ${-diff}%p 적었어요`
        : '아무것도 안 했을 때와 상품 수확이 같았어요';
  return (
    <View style={styles.compare}>
      <AppText weight="bold" style={{ fontSize: 17, color: Colors.text }}>
        아무것도 안 했을 때 vs 내 온실
      </AppText>
      <AppText variant="body" style={{ color: diff >= 0 ? FarmColors.goodText : Colors.dangerDark }}>
        {headline}
      </AppText>
      <View style={styles.compareHead}>
        <View style={{ flex: 1 }} />
        <AppText variant="caption" style={styles.compareCol}>
          안 했을 때
        </AppText>
        <AppText variant="caption" style={[styles.compareCol, { color: Colors.primary }]}>
          내 온실
        </AppText>
      </View>
      <CompareRow label="상품 수확" a={`${farmer.premiumHarvestPct}%`} b={`${mine.premiumHarvestPct}%`} />
      <CompareRow label="수확률" a={`${farmer.harvestPct}%`} b={`${mine.harvestPct}%`} />
      <CompareRow label="상품 비율" a={`${farmer.qualityPct}%`} b={`${mine.qualityPct}%`} />
      <CompareRow label="등급" a={farmer.grade} b={mine.grade} />
      {crises.length ? (
        <View style={{ gap: Spacing.sm, marginTop: Spacing.xs }}>
          <AppText weight="bold" style={{ fontSize: 14, color: Colors.textMuted }}>
            위기 때 피해 (안 했을 때 → 내 온실)
          </AppText>
          {crises.map((c) => (
            <View key={c.week} style={styles.crisis}>
              <View style={styles.crisisWeek}>
                <WeekNo week={c.week} size={18} color={CAUSE_COLOR[c.kind]} />
              </View>
              <View style={{ flex: 1 }}>
                <AppText weight="bold" style={{ fontSize: 14, color: Colors.text }} numberOfLines={1}>
                  {c.title}
                </AppText>
                <AppText variant="caption" numberOfLines={1}>
                  내 대응: {c.myChoice}
                </AppText>
              </View>
              <AppText weight="bold" style={{ fontSize: 14, color: Colors.textSecondary }}>
                −{c.farmerLossPct}%
              </AppText>
              <AppText style={{ color: Colors.textSecondary }}>→</AppText>
              <AppText
                weight="bold"
                style={{ fontSize: 14, color: c.myLossPct < c.farmerLossPct ? FarmColors.goodText : Colors.dangerDark }}>
                −{c.myLossPct}%
              </AppText>
            </View>
          ))}
        </View>
      ) : null}
      {/* TODO: 스마트팜 데이터 마트 "비슷한 날 다른 토마토 농가" 비교 (기획서 v0.4 2.1·7장) */}
      <AppText variant="tiny">
        안 했을 때 = 파주 온실 실측 기록 그대로, 물 주기·곁순 따기를 포함해 카드와 위기 대응을 하나도 고르지 않고 계산한
        값이에요. 다른 토마토 농가와의 비교는 데이터 연결 후 추가돼요.
      </AppText>
    </View>
  );
}

function CompareRow({ label, a, b }: { label: string; a: string; b: string }) {
  return (
    <View style={styles.compareRow}>
      <AppText variant="body" style={{ flex: 1, color: Colors.text }}>
        {label}
      </AppText>
      <AppText weight="bold" style={[styles.compareCol, { fontSize: 16, color: Colors.textSecondary }]}>
        {a}
      </AppText>
      <AppText weight="bold" style={[styles.compareCol, { fontSize: 16, color: Colors.primary }]}>
        {b}
      </AppText>
    </View>
  );
}

function LedgerRow({
  label,
  value,
  note,
  minus,
  bold,
  muted,
}: {
  label: string;
  value: string;
  note?: string;
  minus?: boolean;
  bold?: boolean;
  muted?: boolean;
}) {
  return (
    <View style={{ gap: 2 }}>
      <View style={styles.ledgerRow}>
        <AppText weight={bold ? 'bold' : undefined} variant="body" style={{ flex: 1, color: Colors.text, fontSize: 15 }}>
          {label}
        </AppText>
        <AppText
          weight="bold"
          style={{ fontSize: 15, color: muted ? Colors.textSecondary : minus ? Colors.dangerDark : Colors.text }}>
          {value}
        </AppText>
      </View>
      {note ? <AppText variant="tiny">{note}</AppText> : null}
    </View>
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
      <AppText weight="bold" style={{ fontSize: 15, color: on ? Colors.onPrimary : Colors.text }}>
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
  compare: {
    padding: Spacing.lg,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#CFE1C3',
    backgroundColor: FarmColors.goodSoft,
    gap: Spacing.sm,
  },
  compareHead: { flexDirection: 'row', alignItems: 'center', marginTop: Spacing.xs },
  compareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: '#CFE1C3',
  },
  compareCol: { width: 84, textAlign: 'center' },
  crisis: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: 12,
    backgroundColor: Colors.surface,
  },
  crisisWeek: { width: 40, alignItems: 'center' },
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
  weekCol: { width: 48, paddingRight: Spacing.md, borderRightWidth: 2, borderRightColor: Colors.border, alignItems: 'center' },
  causeHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ledger: {
    padding: Spacing.lg,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: Spacing.sm,
  },
  ledgerRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  divider: { height: 1, backgroundColor: Colors.divider, marginVertical: Spacing.xs },
  lesson: {
    gap: Spacing.xs,
    padding: Spacing.lg,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderColor: Colors.border,
  },
  learn: {
    padding: Spacing.lg,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#EED9A8',
    backgroundColor: Colors.parentSoft,
    gap: Spacing.sm,
  },
  eduLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: 14,
    backgroundColor: Colors.surface,
  },
  link: { color: Colors.primary, textDecorationLine: 'underline', fontSize: 16 },
  buttons: { flexDirection: 'row', gap: Spacing.md },
});
