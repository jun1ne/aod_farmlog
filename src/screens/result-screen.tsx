import { useRouter } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { Colors, FarmColors, Spacing } from '@/constants/theme';
import { findDexCard } from '@/data/dex-cards';
import { summarize } from '@/engine';
import { budgetReport, REAL_PROFIT_RATE, won as wonSigned, type BudgetReport, type LedgerGroup } from '@/engine/budget';

import { useGame } from './game-store';
import { EduSection } from './parts/edu-section';
import { GameLayout } from './parts/game-layout';
import { VerifyButton } from './parts/verify-button';
import { GameButton, HomeButton } from './parts/widgets';
import { compareWithFarmer, type FarmerCompare } from './result-compare';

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

/** ④ 결과 화면: 등급·수확률·내 농사 결과(위기 때 피해)·원인 분석·농사 장부·얻은 지식·교육 연결 */
export default function ResultScreen() {
  const router = useRouter();
  const { state, settings, weeks, start, lastResult } = useGame();
  const [tab, setTab] = useState<Tab>('cause');
  const summary = summarize(state);
  const compare = useMemo(() => compareWithFarmer(state, weeks), [state, weeks]);
  // 매출·비용 장부 (src/engine/budget.ts, 근거: docs/코드설명/08_예산_근거.txt)
  const budget = useMemo(
    () => budgetReport(state, weeks, settings, { harvestPct: summary.harvestPct, qualityPct: summary.qualityPct }),
    [state, weeks, settings, summary.harvestPct, summary.qualityPct],
  );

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
        <Tile label="순이익" value={wonSigned(budget.profit)} />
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
              label="같은 조건으로 재도전"
              outline
              onPress={() => {
                start(settings);
                router.replace('/play');
              }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <GameButton label="다른 조건 도전" onPress={() => router.dismissTo('/')} />
          </View>
        </View>
      }>
      {/* ⚠ 개발용(웹): 이 판을 검증 도구로 보내 엑셀 열기 — 배포 빌드(__DEV__ false)·휴대폰에서는 안 보임 */}
      {__DEV__ && Platform.OS === 'web' ? <VerifyButton settings={settings} state={state} summary={summary} /> : null}
      <ProfitPanel budget={budget} />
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
        <LedgerTab budget={budget} />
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

/** 내 농사 결과: 수확률·상품 비율·등급 + 위기 때 피해 (12-08 회의: "기본 온실" 비교는 뜻이 모호해서 뺌) */
function FarmerComparePanel({ compare }: { compare: FarmerCompare }) {
  const { mine, crises } = compare;
  return (
    <View style={styles.compare}>
      <AppText weight="bold" style={{ fontSize: 17, color: Colors.text }}>
        내 농사 결과
      </AppText>
      <ResultRow label="수확률" value={`${mine.harvestPct}%`} />
      <ResultRow label="상품 비율" value={`${mine.qualityPct}%`} />
      <ResultRow label="등급" value={mine.grade} />
      {crises.length ? (
        <View style={{ gap: Spacing.sm, marginTop: Spacing.xs }}>
          <AppText weight="bold" style={{ fontSize: 14, color: Colors.textMuted }}>
            위기 때 피해 (수확 감소)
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
              <AppText weight="bold" style={{ fontSize: 14, color: c.myLossPct > 0 ? Colors.dangerDark : FarmColors.goodText }}>
                −{c.myLossPct}%
              </AppText>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function ResultRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.compareRow}>
      <AppText variant="body" style={{ flex: 1, color: Colors.text }}>
        {label}
      </AppText>
      <AppText weight="bold" style={[styles.compareCol, { fontSize: 16, color: Colors.primary }]}>
        {value}
      </AppText>
    </View>
  );
}

/** 맨 위 한 줄: 매출 − 비용 = 순이익, 소득률을 실제 농가와 비교 */
function ProfitPanel({ budget }: { budget: BudgetReport }) {
  const good = budget.profitRate >= REAL_PROFIT_RATE;
  return (
    <View style={styles.compare}>
      <AppText weight="bold" style={{ fontSize: 17, color: Colors.text }}>
        이번 농사 수입
      </AppText>
      <AppText variant="body" style={{ color: Colors.text }}>
        매출 {wonSigned(budget.revenue)} − 비용 {wonSigned(budget.cost)} ={' '}
        <AppText weight="bold" style={{ color: budget.profit >= 0 ? FarmColors.goodText : Colors.dangerDark }}>
          순이익 {wonSigned(budget.profit)}
        </AppText>
      </AppText>
      <AppText variant="caption" style={{ color: good ? FarmColors.goodText : Colors.textMuted }}>
        소득률 {budget.profitRate}% · 실제 토마토 농가 평균 {REAL_PROFIT_RATE}% (2024 농산물소득조사)
      </AppText>
      <AppText variant="tiny">
        10a(약 300평) 기준. 수확 {budget.harvestKg.toLocaleString()}kg(상품만)에 수확한 달의 토마토 가격을 곱했어요. 자세한 내용은 농사 장부에서 볼 수 있어요.
      </AppText>
    </View>
  );
}

const GROUP_ORDER: LedgerGroup[] = ['설비 설치', '설비 운영', '소모', '위기 대응', '기본 경영비', '일손'];

/** 농사 장부: 매출(수확 주별) → 비용(종류별 소계) → 순이익 */
function LedgerTab({ budget }: { budget: BudgetReport }) {
  const sales = budget.items.filter((i) => i.group === '매출').sort((a, b) => parseInt(a.label) - parseInt(b.label));
  return (
    <View style={styles.ledger}>
      <LedgerRow label="매출" value={wonSigned(budget.revenue)} bold />
      {sales.length === 0 ? (
        <AppText variant="caption">수확한 토마토가 없어요.</AppText>
      ) : (
        sales.map((i) => <LedgerRow key={i.label} label={`  ${i.label}`} value={wonSigned(i.amount)} note={`  ${i.detail}`} />)
      )}
      <View style={styles.divider} />
      {GROUP_ORDER.map((g) => {
        const list = budget.items.filter((i) => i.group === g);
        if (!list.length) return null;
        const total = list.reduce((s, i) => s + i.amount, 0);
        return (
          <View key={g} style={{ gap: Spacing.xs }}>
            <LedgerRow label={g} value={total ? `−${wonSigned(total)}` : '0원'} minus={total > 0} bold />
            {list.map((i) => (
              <LedgerRow key={`${g}-${i.label}`} label={`  ${i.label}`} value={i.amount ? `−${wonSigned(i.amount)}` : '0원'} note={`  ${i.detail}`} />
            ))}
          </View>
        );
      })}
      <View style={styles.divider} />
      <LedgerRow label="비용 합계" value={`−${wonSigned(budget.cost)}`} minus bold />
      <LedgerRow label="순이익" value={wonSigned(budget.profit)} bold />
      <AppText variant="tiny">
        설비는 처음 쓸 때 설치하고, 설치비는 여러 해에 나눈 이번 작기 몫만 넣었어요. 일손은 농가 본인 노동이라 0원이에요(농산물소득조사 경영비 기준). 근거: 농촌진흥청 농산물소득조사·농업기술길잡이, 지원사업 단가, 농사용 전기요금 등.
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
