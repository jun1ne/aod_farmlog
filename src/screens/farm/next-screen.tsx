/**
 * 5 다음 단계 (담당: 최준원) — 화면 시안 "5 다음 단계" 그대로
 * 결과에 맞춰 순서를 바꾼 펼침 카드 4개(임대형 · 교육 · ICT 장비 지원 · 온실 신축 지원) + 공고 보기 + 결과 저장.
 */
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { investmentOf, man } from '@/sim/farm-plan';
import { useFarm } from '@/sim/store';
import { educationEvents, RENTAL_FARMS } from '@/sim/support-info';

import { Button, P, Screen, T, useThemeMode } from './ui';

const SMARTFARM_KOREA = 'https://www.smartfarmkorea.net';

type CardId = 'rent' | 'edu' | 'ict' | 'house';

export default function NextScreen() {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  useThemeMode();
  const f = useFarm();
  const inv = investmentOf(f.plan);
  const path = inv.rent ? 'rent' : inv.paybackYears > 7 || inv.own > 10000 ? 'rentFirst' : 'build';
  const [open, setOpen] = useState(0);
  const [saved, setSaved] = useState(false);

  // 이번 운영에서 어려웠던 것 (교육 카드에 씀)
  const hard: string[] = [];
  if (f.results.some((w) => w.coldHours > 0)) hard.push('밤 난방');
  if (f.results.some((w) => w.hotHours > 0)) hard.push('낮 고온');
  if (f.results.some((w) => w.risks.some((r) => !r.pest && r.value >= 40))) hard.push('고습');
  if (f.results.some((w) => w.outbreaks.length)) hard.push('병해충 방제');
  const edu = educationEvents(2);
  const rentNames = RENTAL_FARMS.map((r) => r.title.split(' ')[0]).slice(0, 3).join('·');

  const cards: Record<CardId, { title: string; who: string; body: string; url?: string }> = {
    rent: {
      title: '임대형 스마트팜', who: '내 돈 부담을 줄이고 먼저 운영해 보기',
      body: `지자체가 지은 스마트팜을 빌려 몇 년 동안 직접 운영해요. 2026년에도 ${rentNames} 등에서 입주자를 뽑았어요(보도). 지역마다 자격과 기간이 달라요.`,
    },
    edu: {
      title: '스마트팜 교육 · 청년창업보육센터', who: '운영 경험을 먼저 쌓기',
      body: `청년 대상 장기 교육과 실습 온실 운영 과정이 있어요.${hard.length ? ` 이번 결과에서 어려웠던 부분(${hard.join(', ')})을 교육 때 먼저 물어보세요.` : ''}${edu.length ? ` 다가오는 교육: ${edu.map((e) => `${e.who} ${e.title}(${e.what.slice(5, 10).replace('-', '/')})`).join(', ')}.` : ' 지금 열려 있는 교육은 농업교육포털(agriedu.net)에서 찾아볼 수 있어요.'}`,
      url: 'https://www.agriedu.net',
    },
    ict: {
      title: 'ICT융복합확산 (장비 지원)', who: '이미 온실이 있거나 지을 계획일 때',
      body: '제어기·개폐기·커튼·관수 같은 장비를 국비 25 · 지방비 30 · 융자 25 · 자부담 20%로 지원해요. 한도 2억 원. 보통 전년도에 시·군에 신청해 예비 선정돼요. 전기·유류 냉난방기는 빠져요.',
      url: SMARTFARM_KOREA,
    },
    house: {
      title: '온실 신축 지원', who: '온실을 새로 지을 때',
      body: '온실 짓는 비용은 장비 지원과 다른 사업이에요. 연동 0.3ha 이상, 사업단가(유리 ㎡당 30만 · 비닐 7.5만)까지 국비 20 · 지방비 30 · 융자 30 · 자부담 20%예요(2026 공모). 자격은 시·군 농업기술센터에 확인하세요.',
      url: SMARTFARM_KOREA,
    },
  };
  const order: CardId[] = path === 'build' ? ['ict', 'house', 'edu', 'rent'] : ['rent', 'edu', 'ict', 'house'];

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
      <View style={{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 6 }}>
        <T size={11} w="medium" color={P.mute} style={{ letterSpacing: 1 }}>STEP 4 / 4 · 결과에 맞춘 다음 단계</T>
        <T size={21} w="bold" style={{ marginTop: 2 }}>이제 무엇을 하면 될까요</T>
      </View>
      <View style={{ marginTop: 8, marginHorizontal: 16, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: P.noteBg, borderWidth: 1, borderColor: P.goodBd, borderRadius: 14 }}>
        <T size={12} color={P.noteText} style={{ lineHeight: 19 }}>
          {path === 'build' ? (
            <>처음 내 돈 <T size={12} w="bold">{`${man(inv.own)} 원`}</T>, 회수 약 {inv.paybackYears.toFixed(1)}년이에요. <T size={12} w="bold" color={P.accent}>지원사업 공고를 먼저 확인하는 길</T>을 위에 두었어요.</>
          ) : path === 'rentFirst' ? (
            <>처음 내 돈이 <T size={12} w="bold">{`${man(inv.own)} 원`}</T>이에요. 바로 짓기보다 <T size={12} w="bold" color={P.accent}>빌려서 먼저 해 보는 길</T>을 위에 두었어요.</>
          ) : (
            <>임대형으로 시작하면 처음 돈은 <T size={12} w="bold">연 임대료</T>뿐이에요. <T size={12} w="bold" color={P.accent}>모집 조건을 확인하는 길</T>을 위에 두었어요.</>
          )}
        </T>
      </View>
      <View style={{ paddingTop: 10, paddingHorizontal: 16, gap: 8 }}>
        {order.map((id, i) => {
          const c = cards[id], isOpen = open === i, rec = i === 0;
          return (
            <View key={id} style={{ backgroundColor: P.surface, borderWidth: 1, borderColor: rec ? P.goodBd : P.border, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14 }}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: isOpen }} onPress={() => setOpen(isOpen ? -1 : i)} style={{ minHeight: 36, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <T size={14} w="bold">{c.title}</T>
                    {rec ? <View style={{ backgroundColor: P.accent, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4 }}><T size={10} w="bold" color={P.onAccent}>추천</T></View> : null}
                  </View>
                  <T size={11} color={P.mute} style={{ marginTop: 2 }}>{c.who}</T>
                </View>
                <View style={{ transform: [{ rotate: isOpen ? '180deg' : '0deg' }] }}>
                  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={P.mute} strokeWidth={2.2} strokeLinecap="round">
                    <Path d="M6 9l6 6 6-6" />
                  </Svg>
                </View>
              </Pressable>
              {isOpen ? (
                <>
                  <T size={12} color={P.sub} style={{ lineHeight: 19, marginTop: 6 }}>{c.body}</T>
                  {c.url ? (
                    <Pressable onPress={() => WebBrowser.openBrowserAsync(c.url!)} style={{ marginTop: 6, alignSelf: 'flex-start', paddingVertical: 4 }}>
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
