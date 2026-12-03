import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Screen } from '@/components/ui';
import { Colors, FarmColors, Spacing } from '@/constants/theme';
import {
  DEX_CARDS,
  DEX_CATEGORY_LABEL,
  DEX_CATEGORY_ORDER,
  type DexCard,
  type DexTone,
} from '@/data/dex-cards';

import { useGame } from './game-store';
import { DexArt } from './parts/dex-art';
import { Bar, HomeButton } from './parts/widgets';

const TONE: Record<DexTone, { color: string; soft: string }> = {
  heat: { color: FarmColors.temp, soft: FarmColors.tempSoft },
  cold: { color: FarmColors.causeCold, soft: '#E6E9F6' },
  humid: { color: FarmColors.humid, soft: FarmColors.humidSoft },
  water: { color: FarmColors.water, soft: '#E0EEF8' },
  money: { color: Colors.parentDark, soft: Colors.parentSoft },
  growth: { color: FarmColors.growth, soft: FarmColors.goodSoft },
  light: { color: FarmColors.light, soft: FarmColors.lightSoft },
};

/**
 * 개발 중에만 열어 두는 테스트 카드 (카드 모양 확인용).
 * 배포 빌드(__DEV__ = false)에서는 비어 있어서 실제로 모은 카드만 보여요.
 */
const PREVIEW_CARDS = __DEV__ ? ['여름 환기의 한계'] : [];

/** 카드 번호: 도감 목록 순서대로 No.01 ~ */
const cardNo = (card: DexCard) => String(DEX_CARDS.indexOf(card) + 1).padStart(2, '0');

/** 농사 도감: 위기를 겪으며 알게 된 지식 카드. 모은 카드는 기기에 남아요 */
export default function DexScreen() {
  const { collected, state } = useGame();
  const [openCard, setOpenCard] = useState<DexCard>();
  // 개발 모드: 잠긴 카드를 누르면 뒤집어 보고, 다시 누르면 잠금으로 (배포 판에서는 꺼짐, 모은 카드 수에는 안 셈)
  const [peek, setPeek] = useState<string[]>([]);
  const togglePeek = (name: string) => setPeek((p) => (p.includes(name) ? p.filter((n) => n !== name) : [...p, name]));
  const unlocked = (name: string) => collected.includes(name) || PREVIEW_CARDS.includes(name);
  const total = DEX_CARDS.length;
  const got = DEX_CARDS.filter((c) => unlocked(c.name)).length;

  return (
    <Screen withTabs={false}>
      <HomeButton />
      <AppText variant="title" accessibilityRole="header" style={{ fontSize: 26, lineHeight: 34 }}>
        농사 도감
      </AppText>
      <View style={styles.summary}>
        <View style={styles.summaryHead}>
          <AppText weight="bold" style={{ fontSize: 17, color: Colors.text }}>
            모은 카드
          </AppText>
          <AppText weight="bold" style={{ fontSize: 17, color: Colors.primary }}>
            {got} / {total}
          </AppText>
        </View>
        <Bar ratio={got / total} color={FarmColors.growth} />
        <AppText variant="caption">위기에서 고른 선택에 따라 다른 카드를 얻어요. 다른 선택으로 다시 해 보세요.</AppText>
        {PREVIEW_CARDS.length ? (
          <AppText variant="tiny" style={{ color: Colors.parentDark }}>
            개발 중 테스트: ‘{PREVIEW_CARDS.join(', ')}’ 카드를 미리 열어 뒀어요. 잠긴 카드는 누르면 뒤집혀 보이고, 다시 누르면 잠겨요
          </AppText>
        ) : null}
      </View>

      {DEX_CATEGORY_ORDER.map((category) => {
        const cards = DEX_CARDS.filter((c) => c.category === category);
        if (!cards.length) return null;
        return (
          <View key={category} style={styles.section}>
            <AppText weight="bold" style={styles.sectionLabel}>
              {DEX_CATEGORY_LABEL[category]}
            </AppText>
            <View style={styles.grid}>
              {cards.map((card) =>
                unlocked(card.name) ? (
                  <CardFront
                    key={card.name}
                    card={card}
                    isNew={state.dex.includes(card.name)}
                    onPress={() => setOpenCard(card)}
                  />
                ) : __DEV__ && peek.includes(card.name) ? (
                  <CardFront key={card.name} card={card} isNew={false} onPress={() => togglePeek(card.name)} />
                ) : (
                  <CardBack key={card.name} card={card} onPress={__DEV__ ? () => togglePeek(card.name) : undefined} />
                ),
              )}
            </View>
          </View>
        );
      })}

      <CardDetail card={openCard} onClose={() => setOpenCard(undefined)} />
    </Screen>
  );
}

/** 얻은 카드: 위에 그림, 아래에 이름·한 줄 요약 */
function CardFront({ card, isNew, onPress }: { card: DexCard; isNew: boolean; onPress: () => void }) {
  const tone = TONE[card.tone];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${card.name}. ${card.short}. 눌러서 자세히 보기`}
      style={({ pressed }) => [styles.card, { borderColor: tone.color }, pressed && { transform: [{ scale: 0.97 }] }]}>
      <View style={[styles.cardArt, { backgroundColor: tone.soft }]}>
        <View style={styles.cardTop}>
          <AppText weight="bold" style={[styles.cardNo, { color: tone.color }]}>
            No.{cardNo(card)}
          </AppText>
          {isNew ? (
            <View style={styles.newBadge}>
              <AppText weight="bold" style={styles.newText}>
                NEW
              </AppText>
            </View>
          ) : null}
        </View>
        <DexArt kind={card.art} color={tone.color} width={112} />
      </View>
      <View style={styles.cardBody}>
        <AppText weight="bold" style={styles.cardName} numberOfLines={2}>
          {card.name}
        </AppText>
        <AppText variant="caption" numberOfLines={3}>
          {card.short}
        </AppText>
      </View>
      <View style={[styles.cardFoot, { backgroundColor: tone.color }]} />
    </Pressable>
  );
}

/** 아직 못 얻은 카드: 뒷면 + 힌트 */
function CardBack({ card, onPress }: { card: DexCard; onPress?: () => void }) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      style={[styles.card, styles.back]}
      accessibilityLabel={`잠긴 카드 ${cardNo(card)}번. ${card.hint}`}>
      <View style={styles.backArt}>
        <AppText weight="bold" style={styles.backNo}>
          No.{cardNo(card)}
        </AppText>
        <View style={styles.backRing}>
          <AppText weight="bold" style={styles.backMark}>
            ?
          </AppText>
        </View>
        <AppText weight="bold" style={styles.backLogo}>
          팜로그
        </AppText>
      </View>
      <View style={styles.cardBody}>
        <AppText weight="bold" style={[styles.cardName, { color: Colors.textSecondary }]}>
          아직 모르는 카드
        </AppText>
        <AppText variant="caption" numberOfLines={3}>
          {card.hint}
        </AppText>
      </View>
    </Pressable>
  );
}

/** 카드를 누르면 아래에서 올라오는 상세 보기 */
function CardDetail({ card, onClose }: { card?: DexCard; onClose: () => void }) {
  const tone = card ? TONE[card.tone] : TONE.heat;
  return (
    <Modal visible={!!card} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.dim} onPress={onClose} accessibilityLabel="닫기" />
      <SafeAreaView edges={['bottom']} style={styles.sheet}>
        {card ? (
          <ScrollView contentContainerStyle={styles.sheetContent}>
            <View style={[styles.sheetArt, { backgroundColor: tone.soft }]}>
              <AppText weight="bold" style={[styles.cardNo, styles.sheetNo, { color: tone.color }]}>
                No.{cardNo(card)} · {DEX_CATEGORY_LABEL[card.category]}
              </AppText>
              <DexArt kind={card.art} color={tone.color} width={200} />
            </View>
            <AppText weight="bold" style={styles.sheetTitle}>
              {card.name}
            </AppText>
            <AppText weight="bold" style={{ fontSize: 16, color: tone.color }}>
              {card.short}
            </AppText>
            {card.photo ? (
              <View style={styles.photo}>
                {/* TODO: AI허브 시설 작물 질병 진단 이미지에서 고른 실제 잎 사진 */}
                <AppText variant="caption">실제 잎 사진 자리 (AI허브 이미지 연결 예정)</AppText>
              </View>
            ) : null}
            <AppText variant="body" style={{ fontSize: 15, lineHeight: 24 }}>
              {card.body}
            </AppText>
            <View style={[styles.facts, { backgroundColor: tone.soft }]}>
              <AppText weight="bold" style={{ fontSize: 13, color: tone.color }}>
                꼭 기억할 숫자
              </AppText>
              {card.facts.map((f) => (
                <AppText key={f} variant="body" style={{ color: Colors.text }}>
                  · {f}
                </AppText>
              ))}
            </View>
            <AppText variant="tiny">출처: {card.source}</AppText>
            <Pressable onPress={onClose} accessibilityRole="button" style={[styles.close, { backgroundColor: tone.color }]}>
              <AppText weight="bold" style={{ color: Colors.onPrimary, fontSize: 16 }}>
                닫기
              </AppText>
            </Pressable>
          </ScrollView>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  summary: {
    padding: Spacing.lg,
    borderRadius: 20,
    backgroundColor: FarmColors.headerGreen,
    gap: Spacing.sm,
  },
  summaryHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  section: { gap: Spacing.sm, marginTop: Spacing.sm },
  sectionLabel: { fontSize: 15, color: Colors.primaryDark },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },

  // 카드 공통 (두 칸 격자, 세로로 긴 카드)
  card: {
    flexBasis: '47%',
    flexGrow: 1,
    maxWidth: '50%',
    borderRadius: 18,
    borderWidth: 2,
    backgroundColor: Colors.surface,
    overflow: 'hidden',
  },
  cardArt: { height: 124, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: Spacing.xs },
  cardTop: {
    position: 'absolute',
    top: Spacing.sm,
    left: Spacing.sm,
    right: Spacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 1,
  },
  cardNo: { fontSize: 12, letterSpacing: 0.5 },
  newBadge: { backgroundColor: Colors.parent, borderRadius: 999, paddingHorizontal: Spacing.sm, paddingVertical: 1 },
  newText: { fontSize: 11, color: Colors.onPrimary, letterSpacing: 0.5 },
  cardBody: { padding: Spacing.md, gap: Spacing.xs, minHeight: 104 },
  cardName: { fontSize: 16, lineHeight: 22, color: Colors.text },
  cardFoot: { height: 6 },

  // 뒷면
  back: { borderColor: Colors.borderStrong, borderStyle: 'dashed', backgroundColor: '#F8F5EC' },
  backArt: {
    height: 124,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  backNo: { position: 'absolute', top: Spacing.sm, left: Spacing.sm, fontSize: 12, color: '#B9D4AE' },
  backRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 3,
    borderColor: '#B9D4AE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backMark: { fontSize: 26, lineHeight: 32, color: '#E4EFDB' },
  backLogo: { fontSize: 12, color: '#B9D4AE', letterSpacing: 2 },

  // 상세 보기
  dim: { flex: 1, backgroundColor: 'rgba(20, 28, 18, 0.45)' },
  sheet: {
    maxHeight: '86%',
    backgroundColor: Colors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  sheetContent: { padding: Spacing.xl, gap: Spacing.md },
  sheetArt: { borderRadius: 20, alignItems: 'center', paddingTop: Spacing.xxl, paddingBottom: Spacing.sm },
  sheetNo: { position: 'absolute', top: Spacing.md, left: Spacing.md },
  sheetTitle: { fontSize: 24, lineHeight: 32, color: Colors.text },
  photo: {
    height: 140,
    borderRadius: 14,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  facts: { borderRadius: 14, padding: Spacing.md, gap: 2 },
  close: { minHeight: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginTop: Spacing.sm },
});
