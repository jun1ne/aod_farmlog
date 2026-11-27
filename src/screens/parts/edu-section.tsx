import { openBrowserAsync } from 'expo-web-browser';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { Colors, FarmColors, Spacing } from '@/constants/theme';
import education from '@/data/education.json';

/**
 * 결과 화면 "진짜로 배워보기"의 실제 교육·체험 카드
 * 데이터: src/data/education.json (npm run data:education, 모양은 README "데이터 형식")
 *  - events: 농촌진흥청 지방농촌진흥기관 행사일정 (파주 → 경기도 → 그 밖 순서)
 *  - villages: 한국농어촌공사 농촌체험휴양마을 체험프로그램 (경기도, 파주시 먼저)
 */

type EduEvent = {
  id: string;
  center: string;
  region: 'paju' | 'gyeonggi' | 'other';
  title: string;
  start: string | null;
  end: string | null;
  applyStart: string | null;
  applyEnd: string | null;
  place: string | null;
  capacity: number | null;
};

type Village = { village: string; program: string; detail: string; sido: string; sigungu: string };

const EVENTS = education.events as EduEvent[];
const VILLAGES = education.villages as Village[];
const SHOW = 3;
const WELCHON_URL = 'https://www.welchon.com/';
const REGION_LABEL = { paju: '파주', gyeonggi: '경기', other: '전국' } as const;

/** YYYY-MM-DD → "12월 3일" */
function md(date: string | null) {
  if (!date) return '';
  const [, m, d] = date.split('-');
  return `${Number(m)}월 ${Number(d)}일`;
}

function todayStr() {
  const t = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`;
}

export function EduSection() {
  const today = todayStr();
  // 오늘 이후에 끝나는 행사만 (README: 화면에서도 오늘 이후 행사만)
  const events = EVENTS.filter((e) => (e.end ?? e.start ?? '') >= today).slice(0, SHOW);
  const villages = VILLAGES.slice(0, SHOW);

  return (
    <View style={{ gap: Spacing.md }}>
      {events.length ? (
        <View style={{ gap: Spacing.sm }}>
          <AppText weight="bold" style={styles.sub}>
            다가오는 농업기술센터 교육·행사
          </AppText>
          {events.map((e) => {
            const open = !!e.applyEnd && e.applyEnd >= today;
            const period = e.start === e.end || !e.end ? md(e.start) : `${md(e.start)} ~ ${md(e.end)}`;
            return (
              <View key={e.id} style={styles.card}>
                <View style={styles.cardHead}>
                  <View style={[styles.badge, e.region === 'other' ? styles.badgeMuted : styles.badgeHome]}>
                    <AppText weight="bold" style={[styles.badgeText, { color: e.region === 'other' ? Colors.textMuted : FarmColors.goodText }]}>
                      {REGION_LABEL[e.region]}
                    </AppText>
                  </View>
                  <AppText variant="caption" style={{ flex: 1 }} numberOfLines={1}>
                    {e.center}
                  </AppText>
                </View>
                <AppText weight="bold" style={{ fontSize: 15, color: Colors.text }}>
                  {e.title}
                </AppText>
                <AppText variant="caption">
                  {period}
                  {e.place ? ` · ${e.place}` : ''}
                </AppText>
                {e.applyEnd ? (
                  <AppText variant="caption" style={{ color: open ? Colors.primary : Colors.textMuted }}>
                    {open ? `신청 ${md(e.applyEnd)}까지` : '신청 마감'}
                  </AppText>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {villages.length ? (
        <View style={{ gap: Spacing.sm }}>
          <AppText weight="bold" style={styles.sub}>
            파주·경기 농촌체험마을
          </AppText>
          {villages.map((v) => (
            <View key={`${v.village}-${v.program}`} style={styles.card}>
              <View style={styles.cardHead}>
                <AppText weight="bold" style={{ flex: 1, fontSize: 15, color: Colors.text }}>
                  {v.village}
                </AppText>
                <AppText variant="caption">{v.sigungu}</AppText>
              </View>
              <AppText variant="caption">{v.program}</AppText>
            </View>
          ))}
          <Pressable
            accessibilityRole="link"
            onPress={() => openBrowserAsync(WELCHON_URL).catch(() => {})}
            style={({ pressed }) => [styles.more, pressed && { opacity: 0.7 }]}>
            <AppText weight="bold" style={{ color: Colors.primary }}>
              웰촌에서 체험마을 더 보기 ›
            </AppText>
          </Pressable>
        </View>
      ) : null}

      <AppText variant="tiny">
        출처: 농촌진흥청 지방농촌진흥기관 행사일정, 한국농어촌공사 농촌체험휴양마을 체험프로그램 ({education.eventsUpdatedAt} 기준)
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  sub: { fontSize: 14, color: Colors.textMuted },
  card: { gap: 2, padding: Spacing.md, borderRadius: 14, backgroundColor: Colors.surface },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  badgeHome: { backgroundColor: FarmColors.goodSoft },
  badgeMuted: { backgroundColor: Colors.border },
  badgeText: { fontSize: 12 },
  more: { alignSelf: 'flex-start', paddingVertical: Spacing.xs },
});
