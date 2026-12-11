/** 5 다음 단계 (담당: 최준원) — 결과에 맞춘 지원사업 · 임대형 스마트팜 · 교육 안내 */
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Pressable, View } from 'react-native';

import { investmentOf, man } from '@/sim/farm-plan';
import { useFarm } from '@/sim/store';
import { educationEvents, RENTAL_FARMS, SUPPORT_PROGRAMS, type SupportItem } from '@/sim/support-info';

import { Badge, Button, Card, Header, P, Screen, SectionTitle, T } from './ui';

export default function NextScreen() {
  const f = useFarm();
  const inv = investmentOf(f.plan);
  const path = inv.rent ? 'rent' : inv.paybackYears > 7 || inv.own > 10000 ? 'rentFirst' : 'build';
  const lead =
    path === 'build'
      ? `처음 내 돈 ${man(inv.own)} 원, 회수 약 ${inv.paybackYears.toFixed(1)}년이에요. 지원사업 공고를 먼저 확인해 보세요.`
      : path === 'rentFirst'
        ? `처음 내 돈이 ${man(inv.own)} 원이에요. 바로 짓기보다 빌려서 먼저 해 보는 길을 추천해요.`
        : '임대형으로 시작하면 처음 부담이 적어요. 모집 조건을 확인해 보세요.';
  const order: { title: string; items: SupportItem[]; badge?: string }[] =
    path === 'build'
      ? [{ title: '지원사업', items: SUPPORT_PROGRAMS, badge: '추천' }, { title: '임대형 스마트팜', items: RENTAL_FARMS }, { title: '교육 · 행사', items: educationEvents() }]
      : [{ title: '임대형 스마트팜', items: RENTAL_FARMS, badge: '추천' }, { title: '교육 · 행사', items: educationEvents() }, { title: '지원사업', items: SUPPORT_PROGRAMS }];

  return (
    <Screen
      footer={
        <>
          <Button kind="ghost" label="리포트" onPress={() => router.back()} />
          <Button label="다른 설계 해 보기" onPress={() => router.replace('/farm-design')} style={{ flex: 1.5 }} />
        </>
      }>
      <Header step="결과에 맞춘 다음 단계" title="이제 무엇을 하면 될까요" />
      <Card>
        <T size={14} w="bold">{lead}</T>
        <T size={11} color={P.mute} style={{ marginTop: 4 }}>신청은 각 기관 원문 공고에서 해요. 금액과 조건은 공고마다 다를 수 있어요.</T>
      </Card>
      {order.map((sec) => (
        <Card key={sec.title}>
          <SectionTitle right={sec.badge ? <Badge>{sec.badge}</Badge> : undefined}>{sec.title}</SectionTitle>
          {!sec.items.length ? <T size={12} color={P.mute}>지금 열려 있는 창업 교육 공지를 모으는 중이에요. 농업교육포털(agriedu.net)에서도 찾아볼 수 있어요.</T> : null}
          {sec.items.map((it) => (
            <Pressable
              key={it.title}
              disabled={!it.url}
              onPress={() => it.url && WebBrowser.openBrowserAsync(it.url)}
              style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: P.border }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <T size={13} w="bold" style={{ flex: 1 }}>{it.title}</T>
                {it.url ? <T size={11} color={P.accent}>공고 보기 ›</T> : null}
              </View>
              <T size={11.5} color={P.sub}>{it.who}</T>
              <T size={11.5} color={P.sub}>{it.what}</T>
              <T size={10.5} color={P.dim}>{it.source}</T>
            </Pressable>
          ))}
        </Card>
      ))}
    </Screen>
  );
}
