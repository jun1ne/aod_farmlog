/**
 * 5 다음 단계 (담당: 최준원) — 화면 시안 "5 다음 단계"의 카드 4개(임대형 · 교육 · ICT 장비 지원 · 온실 신축 지원) + 공고 보기 + 결과 저장.
 * 12-22 피드백: 하나를 열면 다른 게 닫히던 것 → 여러 개를 함께 열 수 있게(모두 펼치기 포함),
 * 화면을 다시 짬: 위에 내 결과 요약(처음 내 돈 · 투자금 회수 기간 · 수확률), 아래 추천 순서대로 번호 카드 + 핵심 숫자 칩.
 */
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { investmentOf, man } from '@/sim/farm-plan';
import { summarizeSeason } from '@/sim/season';
import { useFarm } from '@/sim/store';
import { educationEvents, RENTAL_FARMS } from '@/sim/support-info';

import { Button, P, Screen, T, ThemeToggle, useThemeMode, WIDE_AT } from './ui';

const SMARTFARM_KOREA = 'https://www.smartfarmkorea.net';

type CardId = 'rent' | 'edu' | 'ict' | 'house';

/** 카드 아이콘 (24 칸 선 그림) */
const ICON: Record<CardId, string> = {
  rent: 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6',
  edu: 'M2 8l10-5 10 5-10 5-10-5zM6 10v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5',
  ict: 'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4',
  house: 'M3 20V11a9 7 0 0 1 18 0v9zM3 20h18M9 20v-5h6v5M12 4v16',
};

function Chip({ text, strong }: { text: string; strong?: boolean }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  return (
    <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: strong ? P.goodChip : P.surface2, borderWidth: 1, borderColor: strong ? P.goodBd : P.border }}>
      <T size={11} w={strong ? 'bold' : 'medium'} color={strong ? P.accent : P.sub}>{text}</T>
    </View>
  );
}

export default function NextScreen() {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  useThemeMode();
  const f = useFarm();
  const { width } = useWindowDimensions();
  const twoCol = width >= WIDE_AT;
  const inv = investmentOf(f.plan);
  const path = inv.rent ? 'rent' : inv.paybackYears > 7 || inv.own > 10000 ? 'rentFirst' : 'build';
  const [open, setOpen] = useState<Set<CardId>>(() => new Set());
  const [saved, setSaved] = useState(false);
  const sum = f.results.length ? summarizeSeason(f.plan, f.core, f.results) : null;

  // 이번 운영에서 어려웠던 것 (교육 카드에 씀)
  const hard: string[] = [];
  if (f.results.some((w) => w.coldHours > 0)) hard.push('밤 난방');
  if (f.results.some((w) => w.hotHours > 0)) hard.push('낮 고온');
  if (f.results.some((w) => w.risks.some((r) => !r.pest && r.value >= 40))) hard.push('고습');
  if (f.results.some((w) => w.outbreaks.length)) hard.push('병해충 방제');
  const edu = educationEvents(2);
  const rentNames = RENTAL_FARMS.map((r) => r.title.split(' ')[0]).slice(0, 3).join('·');

  const cards: Record<CardId, { title: string; who: string; body: string; chips: string[]; url?: string }> = {
    rent: {
      title: '임대형 스마트팜', who: '내 돈 부담을 줄이고 먼저 운영해 보기',
      chips: ['처음 돈 = 연 임대료', '온실·장비는 지자체 것', `2026 모집 ${rentNames}`],
      body: `지자체가 지은 스마트팜을 빌려 몇 년 동안 직접 운영해요. 2026년에도 ${rentNames} 등에서 입주자를 뽑았어요(보도). 지역마다 자격과 기간이 달라요.`,
    },
    edu: {
      title: '스마트팜 교육 · 청년창업보육센터', who: '운영 경험을 먼저 쌓기',
      chips: ['청년 장기 교육', '실습 온실 운영', ...(hard.length ? [`이번에 어려웠던 것: ${hard.join('·')}`] : [])],
      body: `청년 대상 장기 교육과 실습 온실 운영 과정이 있어요.${hard.length ? ` 이번 결과에서 어려웠던 부분(${hard.join(', ')})을 교육 때 먼저 물어보세요.` : ''}${edu.length ? ` 다가오는 교육: ${edu.map((e) => `${e.who} ${e.title}(${e.what.slice(5, 10).replace('-', '/')})`).join(', ')}.` : ' 지금 열려 있는 교육은 농업교육포털(agriedu.net)에서 찾아볼 수 있어요.'}`,
      url: 'https://www.agriedu.net',
    },
    ict: {
      title: 'ICT융복합확산 (장비 지원)', who: '이미 온실이 있거나 지을 계획일 때',
      chips: ['국비 25 · 지방비 30', '융자 25 · 자부담 20%', '한도 2억 원'],
      body: '제어기·개폐기·커튼·관수 같은 장비를 국비 25 · 지방비 30 · 융자 25 · 자부담 20%로 지원해요. 한도 2억 원. 보통 전년도에 시·군에 신청해 예비 선정돼요. 전기·유류 냉난방기는 빠져요.',
      url: SMARTFARM_KOREA,
    },
    house: {
      title: '온실 신축 지원', who: '온실을 새로 지을 때',
      chips: ['연동 0.3ha 이상', '국비 20 · 지방비 30', '융자 30 · 자부담 20%'],
      body: '온실 짓는 비용은 장비 지원과 다른 사업이에요. 연동 0.3ha 이상, 사업단가(유리 ㎡당 30만 · 비닐 7.5만)까지 국비 20 · 지방비 30 · 융자 30 · 자부담 20%예요(2026 공모). 자격은 시·군 농업기술센터에 확인하세요.',
      url: SMARTFARM_KOREA,
    },
  };
  const order: CardId[] = path === 'build' ? ['ict', 'house', 'edu', 'rent'] : ['rent', 'edu', 'ict', 'house'];
  const allOpen = order.every((id) => open.has(id));
  const toggle = (id: CardId) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const pay = inv.paybackYears;
  const stats = [
    inv.rent ? { name: '처음 돈', v: `연 ${man(inv.rentYear ?? 0)}`, sub: '임대료' } : { name: '처음 내 돈', v: man(inv.own), sub: '보조·융자 뺀 금액' },
    inv.rent ? { name: '1년 운영비', v: man(inv.opex), sub: '소득조사 경영비' } : { name: '투자금 회수 기간', v: `약 ${pay < 10 ? pay.toFixed(1) : Math.round(pay)}년`, sub: '농가 평균 소득 기준' },
    sum ? { name: '이번 운영 수확률', v: `${sum.harvestPct}%`, sub: `상품 ${sum.premiumPct}%` } : { name: '이번 운영', v: '–', sub: '아직 진행 전' },
  ];
  const headline = path === 'build'
    ? <>지원사업 공고를 <T size={17} w="bold" color={P.accent}>먼저 확인</T>하고 지어 보세요</>
    : path === 'rentFirst'
      ? <>바로 짓기보다 <T size={17} w="bold" color={P.accent}>빌려서 먼저</T> 해 보세요</>
      : <>임대형 <T size={17} w="bold" color={P.accent}>모집 조건</T>부터 확인해 보세요</>;
  const why = path === 'build'
    ? `처음 내 돈 ${man(inv.own)} 원, 투자금 회수 기간 약 ${pay.toFixed(1)}년이라 직접 지어도 될 만해요.`
    : path === 'rentFirst'
      ? `처음 내 돈이 ${man(inv.own)} 원이고 회수에 약 ${pay < 10 ? pay.toFixed(1) : Math.round(pay)}년이 걸려요. 임대로 운영 경험부터 쌓는 게 안전해요.`
      : '임대형으로 시작하면 처음 돈은 연 임대료뿐이에요.';

  return (
    <Screen
      footer={
        <View style={{ flex: 1, gap: 8 }}>
          <Button label="스마트팜코리아에서 공고 보기" onPress={() => WebBrowser.openBrowserAsync(SMARTFARM_KOREA)} style={{ flex: 0, minHeight: 52 }} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button kind="ghost" label={saved ? '저장했어요' : '결과 저장'} onPress={() => { f.saveReport(); setSaved(true); }} style={{ minHeight: 48 }} />
            <Button kind="ghost" label="다른 설계 해 보기" onPress={() => router.replace('/farm-design')} style={{ minHeight: 48 }} />
          </View>
        </View>
      }>
      <View style={{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 4, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <T size={11} w="medium" color={P.mute} style={{ letterSpacing: 1 }}>STEP 4 / 4 · 결과에 맞춘 다음 단계</T>
          <T size={21} w="bold" style={{ marginTop: 2 }}>이제 무엇을 하면 될까요</T>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Pressable onPress={() => router.replace('/report')} style={{ paddingVertical: 6 }}>
            <T size={12} color={P.mute}>리포트로</T>
          </Pressable>
          <ThemeToggle size={36} />
        </View>
      </View>

      {/* 내 결과 요약 */}
      <View style={{ marginTop: 10, marginHorizontal: 16, paddingVertical: 16, paddingHorizontal: 16, borderRadius: 18, backgroundColor: P.noteBg, borderWidth: 1, borderColor: P.goodBd }}>
        <T size={11} w="bold" color={P.accent} style={{ letterSpacing: 1 }}>추천하는 길</T>
        <T size={17} w="bold" color={P.noteText} style={{ marginTop: 4, lineHeight: 24 }}>{headline}</T>
        <T size={12} color={P.noteText} style={{ marginTop: 4, lineHeight: 18, opacity: 0.85 }}>{why}</T>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 12 }}>
          {stats.map((x) => (
            <View key={x.name} style={{ flex: 1, backgroundColor: P.surface, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10 }}>
              <T size={10.5} color={P.mute} numberOfLines={1}>{x.name}</T>
              <T size={16} w="bold" style={{ marginTop: 2, letterSpacing: -0.3 }} numberOfLines={1}>{x.v}</T>
              <T size={10} color={P.faint} numberOfLines={1}>{x.sub}</T>
            </View>
          ))}
        </View>
      </View>

      <View style={{ marginTop: 16, marginHorizontal: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T size={14} w="bold">추천 순서</T>
        <Pressable
          accessibilityRole="button"
          onPress={() => setOpen(allOpen ? new Set() : new Set(order))}
          style={{ minHeight: 32, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: P.border2, justifyContent: 'center' }}>
          <T size={12} color={P.sub}>{allOpen ? '모두 접기' : '모두 펼치기'}</T>
        </Pressable>
      </View>

      <View style={{ paddingTop: 8, paddingHorizontal: 16, flexDirection: twoCol ? 'row' : 'column', flexWrap: 'wrap', gap: 10 }}>
        {order.map((id, i) => {
          const c = cards[id], isOpen = open.has(id), rec = i === 0;
          return (
            <View
              key={id}
              style={{ width: twoCol ? '48.9%' : '100%', backgroundColor: P.surface, borderWidth: rec ? 1.5 : 1, borderColor: rec ? P.accent : P.border, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 14 }}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: isOpen }} onPress={() => toggle(id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: rec ? P.accent : P.surface2, alignItems: 'center', justifyContent: 'center' }}>
                  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={rec ? P.onAccent : P.sub} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                    <Path d={ICON[id]} />
                  </Svg>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <T size={11} w="bold" color={P.mute}>{`${i + 1}`}</T>
                    <T size={14.5} w="bold">{c.title}</T>
                    {rec ? <View style={{ backgroundColor: P.accent, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4 }}><T size={10} w="bold" color={P.onAccent}>먼저</T></View> : null}
                  </View>
                  <T size={11.5} color={P.mute} style={{ marginTop: 1 }}>{c.who}</T>
                </View>
                <View style={{ transform: [{ rotate: isOpen ? '180deg' : '0deg' }] }}>
                  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={P.mute} strokeWidth={2.2} strokeLinecap="round">
                    <Path d="M6 9l6 6 6-6" />
                  </Svg>
                </View>
              </Pressable>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 10 }}>
                {c.chips.map((t, j) => <Chip key={t} text={t} strong={j === 0} />)}
              </View>
              {isOpen ? (
                <>
                  <View style={{ height: 1, backgroundColor: P.border, marginVertical: 10 }} />
                  <T size={12.5} color={P.sub} style={{ lineHeight: 20 }}>{c.body}</T>
                  {c.url ? (
                    <Pressable onPress={() => WebBrowser.openBrowserAsync(c.url!)} style={{ marginTop: 8, alignSelf: 'flex-start', minHeight: 34, paddingHorizontal: 12, borderRadius: 999, backgroundColor: P.surface2, borderWidth: 1, borderColor: P.border2, justifyContent: 'center' }}>
                      <T size={12} w="bold" color={P.accent}>원문 보기 ›</T>
                    </Pressable>
                  ) : null}
                </>
              ) : null}
            </View>
          );
        })}
      </View>
    </Screen>
  );
}
