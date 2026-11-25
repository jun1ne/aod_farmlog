import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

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
import { Bar } from './parts/widgets';

const TONE: Record<DexTone, { color: string; soft: string }> = {
  heat: { color: FarmColors.temp, soft: FarmColors.tempSoft },
  cold: { color: FarmColors.causeCold, soft: '#E6E9F6' },
  humid: { color: FarmColors.humid, soft: FarmColors.humidSoft },
  water: { color: FarmColors.water, soft: FarmColors.humidSoft },
  money: { color: Colors.parentDark, soft: Colors.parentSoft },
};

/** 농사 도감: 위기를 겪으며 알게 된 지식 카드. 모은 카드는 기기에 남아요 */
export default function DexScreen() {
  const { collected, state } = useGame();
  const [open, setOpen] = useState<string>();
  const total = DEX_CARDS.length;
  const got = DEX_CARDS.filter((c) => collected.includes(c.name)).length;

  return (
    <Screen withTabs={false}>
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
      </View>

      {DEX_CATEGORY_ORDER.map((category) => {
        const cards = DEX_CARDS.filter((c) => c.category === category);
        if (!cards.length) return null;
        return (
          <View key={category} style={styles.section}>
            <AppText weight="bold" style={styles.sectionLabel}>
              {DEX_CATEGORY_LABEL[category]}
            </AppText>
            {cards.map((card) => (
              <DexCardView
                key={card.name}
                card={card}
                unlocked={collected.includes(card.name)}
                isNew={state.dex.includes(card.name)}
                open={open === card.name}
                onPress={() => setOpen(open === card.name ? undefined : card.name)}
              />
            ))}
          </View>
        );
      })}
    </Screen>
  );
}

function DexCardView({
  card,
  unlocked,
  isNew,
  open,
  onPress,
}: {
  card: DexCard;
  unlocked: boolean;
  isNew: boolean;
  open: boolean;
  onPress: () => void;
}) {
  const tone = TONE[card.tone];

  if (!unlocked) {
    return (
      <View style={[styles.card, styles.locked]} accessibilityLabel={`잠긴 카드. ${card.hint}`}>
        <View style={[styles.mark, { backgroundColor: Colors.surfaceMuted }]}>
          <AppText style={{ fontSize: 18 }}>🔒</AppText>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText weight="bold" style={{ fontSize: 16, color: Colors.textSecondary }}>
            아직 모르는 카드
          </AppText>
          <AppText variant="caption">{card.hint}</AppText>
        </View>
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      style={[styles.card, { borderColor: open ? tone.color : Colors.border }]}>
      <View style={styles.cardHead}>
        <View style={[styles.mark, { backgroundColor: tone.soft }]}>
          <AppText weight="bold" style={{ fontSize: 18, color: tone.color }}>
            📖
          </AppText>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={styles.titleRow}>
            <AppText weight="bold" style={{ fontSize: 16, color: Colors.text, flexShrink: 1 }}>
              {card.name}
            </AppText>
            {isNew ? (
              <View style={styles.newBadge}>
                <AppText weight="bold" style={{ fontSize: 11, color: Colors.onPrimary }}>
                  이번 판
                </AppText>
              </View>
            ) : null}
          </View>
          <AppText variant="body">{card.short}</AppText>
        </View>
        <AppText style={{ color: Colors.textSecondary, fontSize: 16 }}>{open ? '▴' : '▾'}</AppText>
      </View>

      {open ? (
        <View style={styles.detail}>
          {card.photo ? (
            <View style={styles.photo}>
              {/* TODO: AI허브 시설 작물 질병 진단 이미지에서 고른 실제 잎 사진 */}
              <AppText variant="caption">실제 잎 사진 자리 (AI허브 이미지 연결 예정)</AppText>
            </View>
          ) : null}
          <AppText variant="body" style={{ lineHeight: 22 }}>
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
        </View>
      ) : null}
    </Pressable>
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
  card: {
    padding: Spacing.lg,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: Spacing.md,
  },
  locked: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, backgroundColor: '#F8F5EC', borderStyle: 'dashed' },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  mark: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  newBadge: { backgroundColor: Colors.parent, borderRadius: 999, paddingHorizontal: Spacing.sm, paddingVertical: 2 },
  detail: { gap: Spacing.md, paddingTop: Spacing.xs },
  photo: {
    height: 120,
    borderRadius: 12,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  facts: { borderRadius: 12, padding: Spacing.md, gap: 2 },
});
