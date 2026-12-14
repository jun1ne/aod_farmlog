/**
 * 농사 도감 (담당: 최준원). 위기를 겪으며 알게 된 지식 카드. 모은 카드는 기기에 남아요.
 * 12-14: 화면 틀·색은 지금 앱 디자인(설계·운영·리포트 화면, src/screens/farm/ui.tsx)에 맞춤.
 * 카드 그림(parts/dex-art.tsx)은 예전 도감 그림 그대로 씀.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DEX_CARDS, DEX_CATEGORY_LABEL, DEX_CATEGORY_ORDER, type DexCard, type DexTone } from '@/data/dex-cards';

import { P, Screen, T, ThemeToggle, useThemeMode } from './farm/ui';
import { useGame } from './game-store';
import { CardArt } from './parts/dex-art';

/** 카드 색: 지금 디자인의 상태 색에서 고름. 그림 칸은 그 색을 옅게 깐 바탕 */
const toneOf = (t: DexTone) => {
  const c = { heat: P.heat, cold: P.cool, humid: '#5FA8B8', water: '#4FA3D9', money: P.warn, growth: P.accent, light: P.warn }[t];
  return { c, soft: `${c}22` };
};

/**
 * 개발 중에만 열어 두는 테스트 카드 (카드 모양 확인용).
 * 배포 빌드(__DEV__ = false)에서는 비어 있어서 실제로 모은 카드만 보여요.
 */
const PREVIEW_CARDS = __DEV__ ? ['여름 환기의 한계'] : [];

/** 카드 번호: 도감 목록 순서대로 No.01 ~ */
const cardNo = (card: DexCard) => String(DEX_CARDS.indexOf(card) + 1).padStart(2, '0');

export default function DexScreen() {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  useThemeMode();
  const { collected, state } = useGame();
  const [openCard, setOpenCard] = useState<DexCard>();
  // 개발 모드: 잠긴 카드를 누르면 뒤집어 보고, 다시 누르면 잠금으로 (배포 판에서는 꺼짐, 모은 카드 수에는 안 셈)
  const [peek, setPeek] = useState<string[]>([]);
  const togglePeek = (name: string) => setPeek((p) => (p.includes(name) ? p.filter((n) => n !== name) : [...p, name]));
  const unlocked = (name: string) => collected.includes(name) || PREVIEW_CARDS.includes(name);
  const total = DEX_CARDS.length;
  const got = DEX_CARDS.filter((c) => unlocked(c.name)).length;

  return (
    <Screen>
      <View style={{ paddingTop: 14, paddingHorizontal: 20, paddingBottom: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <T size={11} w="medium" color={P.mute} style={{ letterSpacing: 1 }}>위기에서 고른 선택에 따라 다른 카드</T>
          <T size={21} w="bold">농사 도감</T>
        </View>
        <ThemeToggle />
        <Pressable onPress={() => router.replace('/')} style={{ paddingVertical: 6 }} accessibilityRole="button">
          <T size={12} color={P.mute}>처음으로</T>
        </Pressable>
      </View>

      <View style={{ marginHorizontal: 16, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: P.surface, borderWidth: 1, borderColor: P.border }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <T size={13} w="bold">모은 카드</T>
          <T size={22} w="bold" color={P.accent}>
            {got}
            <T size={13} w="medium" color={P.mute}>{` / ${total}`}</T>
          </T>
        </View>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: P.track, marginTop: 8, overflow: 'hidden' }}>
          <View style={{ width: `${Math.round((100 * got) / total)}%`, height: '100%', borderRadius: 3, backgroundColor: P.accent }} />
        </View>
        <T size={11} color={P.mute} style={{ marginTop: 8, lineHeight: 16 }}>다른 선택으로 다시 해 보면 다른 카드를 얻어요.</T>
        {PREVIEW_CARDS.length ? (
          <T size={10.5} color={P.warn} style={{ marginTop: 4, lineHeight: 15 }}>
            {`개발 중 테스트: ‘${PREVIEW_CARDS.join(', ')}’ 카드를 미리 열어 뒀어요. 잠긴 카드는 누르면 뒤집혀 보이고, 다시 누르면 잠겨요`}
          </T>
        ) : null}
      </View>

      {DEX_CATEGORY_ORDER.map((category) => {
        const cards = DEX_CARDS.filter((c) => c.category === category);
        if (!cards.length) return null;
        const n = cards.filter((c) => unlocked(c.name)).length;
        return (
          <View key={category} style={{ paddingHorizontal: 16, marginTop: 16 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8, paddingHorizontal: 4 }}>
              <T size={13.5} w="bold">{DEX_CATEGORY_LABEL[category]}</T>
              <T size={11} color={P.mute}>{`${n} / ${cards.length}`}</T>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {cards.map((card) =>
                unlocked(card.name) ? (
                  <CardFront key={card.name} card={card} isNew={state.dex.includes(card.name)} onPress={() => setOpenCard(card)} />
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

const cardBox = { flexBasis: '47%', flexGrow: 1, maxWidth: '50%', borderRadius: 14, borderWidth: 1, overflow: 'hidden' } as const;

/** 얻은 카드: 위에 그림, 아래에 이름·한 줄 요약 */
function CardFront({ card, isNew, onPress }: { card: DexCard; isNew: boolean; onPress: () => void }) {
  'use no memo';
  const tone = toneOf(card.tone);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${card.name}. ${card.short}. 눌러서 자세히 보기`}
      style={({ pressed }) => [cardBox, { backgroundColor: P.surface, borderColor: P.border }, pressed && { transform: [{ scale: 0.97 }] }]}>
      <View style={{ height: 112, backgroundColor: tone.soft, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 2 }}>
        <View style={{ position: 'absolute', top: 8, left: 10, right: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', zIndex: 1 }}>
          <T size={10.5} w="bold" color={tone.c} style={{ letterSpacing: 0.5 }}>{`No.${cardNo(card)}`}</T>
          {isNew ? (
            <View style={{ backgroundColor: P.warnFill, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 1 }}>
              <T size={9.5} w="bold" color={P.ink}>NEW</T>
            </View>
          ) : null}
        </View>
        <CardArt card={card} color={tone.c} width={104} />
      </View>
      <View style={{ height: 3, backgroundColor: tone.c }} />
      <View style={{ paddingVertical: 9, paddingHorizontal: 10, gap: 3, minHeight: 92 }}>
        <T size={13.5} w="bold" numberOfLines={2} style={{ lineHeight: 18 }}>{card.name}</T>
        <T size={11} color={P.sub} numberOfLines={3} style={{ lineHeight: 15 }}>{card.short}</T>
      </View>
    </Pressable>
  );
}

/** 아직 못 얻은 카드: 뒷면 + 힌트 */
function CardBack({ card, onPress }: { card: DexCard; onPress?: () => void }) {
  'use no memo';
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      style={[cardBox, { backgroundColor: P.surface2, borderColor: P.border2, borderStyle: 'dashed' }]}
      accessibilityLabel={`잠긴 카드 ${cardNo(card)}번. ${card.hint}`}>
      <View style={{ height: 112, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
        <T size={10.5} w="bold" color={P.dim} style={{ position: 'absolute', top: 8, left: 10 }}>{`No.${cardNo(card)}`}</T>
        <View style={{ width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: P.border2, alignItems: 'center', justifyContent: 'center' }}>
          <T size={22} w="bold" color={P.dim}>?</T>
        </View>
        <T size={10.5} w="bold" color={P.dim} style={{ letterSpacing: 2 }}>팜로그</T>
      </View>
      <View style={{ height: 3, backgroundColor: P.border }} />
      <View style={{ paddingVertical: 9, paddingHorizontal: 10, gap: 3, minHeight: 92 }}>
        <T size={13.5} w="bold" color={P.mute}>아직 모르는 카드</T>
        <T size={11} color={P.faint} numberOfLines={3} style={{ lineHeight: 15 }}>{card.hint}</T>
      </View>
    </Pressable>
  );
}

/** 카드를 누르면 아래에서 올라오는 상세 보기 */
function CardDetail({ card, onClose }: { card?: DexCard; onClose: () => void }) {
  'use no memo';
  const tone = toneOf(card?.tone ?? 'growth');
  return (
    <Modal visible={!!card} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(5,10,7,0.55)' }} onPress={onClose} accessibilityLabel="닫기" />
      <SafeAreaView edges={['bottom']} style={{ maxHeight: '86%', backgroundColor: P.bg, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderTopWidth: 1, borderColor: P.border }}>
        {card ? (
          <ScrollView contentContainerStyle={{ padding: 18, gap: 10 }}>
            <View style={{ borderRadius: 14, alignItems: 'center', paddingTop: 30, paddingBottom: 6, backgroundColor: tone.soft, borderWidth: 1, borderColor: P.border }}>
              <T size={11} w="bold" color={tone.c} style={{ position: 'absolute', top: 10, left: 12, letterSpacing: 0.5 }}>
                {`No.${cardNo(card)} · ${DEX_CATEGORY_LABEL[card.category]}`}
              </T>
              <CardArt card={card} color={tone.c} width={190} />
            </View>
            <T size={21} w="bold" style={{ lineHeight: 28 }}>{card.name}</T>
            <T size={13.5} w="bold" color={tone.c} style={{ lineHeight: 19 }}>{card.short}</T>
            {card.photo ? (
              <View style={{ height: 130, borderRadius: 12, backgroundColor: P.surface2, alignItems: 'center', justifyContent: 'center' }}>
                {/* TODO: AI허브 시설 작물 질병 진단 이미지에서 고른 실제 잎 사진 */}
                <T size={11} color={P.mute}>실제 잎 사진 자리 (AI허브 이미지 연결 예정)</T>
              </View>
            ) : null}
            <T size={13} color={P.sub} style={{ lineHeight: 21 }}>{card.body}</T>
            <View style={{ borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, gap: 3, backgroundColor: P.surface, borderWidth: 1, borderColor: P.border }}>
              <T size={11.5} w="bold" color={tone.c}>꼭 기억할 숫자</T>
              {card.facts.map((f) => (
                <T key={f} size={12.5} style={{ lineHeight: 19 }}>{`· ${f}`}</T>
              ))}
            </View>
            <T size={10.5} color={P.faint} style={{ lineHeight: 15 }}>{`출처: ${card.source}`}</T>
            <Pressable onPress={onClose} accessibilityRole="button" style={{ minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 4, backgroundColor: P.accent }}>
              <T size={15} w="bold" color={P.onAccent}>닫기</T>
            </Pressable>
          </ScrollView>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}
