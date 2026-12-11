/** 4 창업 판단 리포트 (담당: 최준원) — 돈 구성 · 운영 결과 · 다른 선택 */
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { CROPS, investmentOf, man, won, type FarmPlan } from '@/sim/farm-plan';
import { md } from '@/sim/greenhouse';
import { regionOf } from '@/sim/regions';
import { summarizeSeason } from '@/sim/season';
import { useFarm } from '@/sim/store';

import { Badge, Button, Card, Header, P, Screen, SectionTitle, Segment, T, Tile } from './ui';

type Tab = 'money' | 'ops' | 'compare';

export default function ReportScreen() {
  const f = useFarm();
  const [tab, setTab] = useState<Tab>('money');
  const inv = investmentOf(f.plan);
  const sum = summarizeSeason(f.plan, f.core, f.results);
  const verdict = inv.rent
    ? ['먼저 빌려서 해 보기 좋아요', P.accent]
    : inv.paybackYears <= 5 ? ['해 볼 만해요', P.accent] : inv.paybackYears <= 10 ? ['신중히 · 회수까지 오래 걸려요', P.warn] : ['다시 생각해 보세요 · 회수가 10년 넘게 걸려요', P.bad];

  return (
    <Screen
      footer={
        <>
          <Button kind="ghost" label={f.finished ? '다시 설계' : '운영으로'} onPress={() => router.replace(f.finished ? '/farm-design' : '/setup')} />
          <Button label="다음 단계 보기" onPress={() => router.push('/next')} style={{ flex: 1.5 }} />
        </>
      }>
      <Header
        step="STEP 4 / 4 · 창업 판단 리포트"
        title="창업 판단 리포트"
        sub={`${regionOf(f.plan.region).name} · ${CROPS[f.plan.crop].name} · ${f.results.length}주 운영${f.finished ? '' : ' (진행 중)'}`}
      />
      <Card>
        <Badge bg={verdict[1]}>{verdict[0]}</Badge>
        <T size={16} w="bold" style={{ marginTop: 6 }}>
          {inv.rent
            ? `연 ${inv.rentYear}만 원으로 시작해요.`
            : `처음에 내 돈 ${man(inv.own)} 원이 들고, 농가 평균만큼 벌면 약 ${inv.paybackYears.toFixed(1)}년 뒤에 되찾아요.`}
        </T>
        <T size={12} color={P.mute}>1년 소득은 2024 농산물소득조사 {CROPS[f.plan.crop].name} {f.plan.method === 'hydro' ? '수경' : '토경'} 평균을 내 면적으로 계산했어요.</T>
      </Card>
      <View style={{ marginHorizontal: 16, marginTop: 10 }}>
        <Segment cols={3} value={tab} onChange={setTab} options={[{ value: 'money', label: '돈 구성' }, { value: 'ops', label: '운영 결과' }, { value: 'compare', label: '다른 선택' }]} />
      </View>

      {tab === 'money' ? (
        <Card>
          <SectionTitle>총 투자에서 내 돈이 되기까지</SectionTitle>
          {inv.rent ? (
            <>
              <Line name="연 임대료" v={`${inv.rentYear}만 원`} />
              <Line name="1년 경영비 (소득조사)" v={`${man(inv.opex)} 원`} />
              <Line name="농가 평균 1년 소득" v={`${man(inv.income)} 원`} />
            </>
          ) : (
            <>
              <Line name="온실 시공" v={`${man(inv.house)} 원`} />
              <Line name="장비" v={`${man(inv.equip)} 원`} />
              <Line name="총 투자" v={`${man(inv.total)} 원`} strong />
              <Line name="− 지원(국비·지방비)" v={`${man(inv.subsidy)} 원`} color={P.accent} />
              <Line name="− 융자" v={`${man(inv.loan)} 원`} color={P.cool} />
              <Line name="= 처음 내 돈" v={`${man(inv.own)} 원`} strong color={P.warn} />
              <Line name="1년 경영비 (소득조사)" v={`${man(inv.opex)} 원`} />
              <Line name="농가 평균 1년 소득" v={`${man(inv.income)} 원`} />
            </>
          )}
          <T size={10.5} color={P.dim} style={{ marginTop: 6 }}>지원 비율: ICT융복합 국비 25·지방비 30·융자 25·자부담 20%(2024 시행지침), 온실 신축 국비 20·지방비 30·융자 30·자부담 20%(2026 공모). 히트펌프는 지원 제외.</T>
        </Card>
      ) : null}

      {tab === 'ops' ? (
        <>
          <Card>
            <SectionTitle>이번 작기 운영</SectionTitle>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Tile name="수확률" value={`${sum.harvestPct}%`} state="피해 없을 때 대비" color={sum.harvestPct >= 80 ? P.accent : P.warn} />
              <Tile name="난방비" value={won(sum.heatWon)} />
              <Tile name="대응·방제" value={won(sum.otherWon)} />
            </View>
            <T size={12} color={P.sub} style={{ marginTop: 8 }}>
              예상 매출 약 {won(sum.revenueWon)} (목표 수확량 × 수확률 × 수확 달 KAMIS 2025 시세)
            </T>
            <T size={11.5} color={P.mute}>잃은 열매: 저온 {sum.lost.cold.toFixed(1)}% · 고온 {sum.lost.heat.toFixed(1)}% · 열과 {sum.lost.crack.toFixed(1)}%</T>
          </Card>
          <Card>
            <SectionTitle>주차별 운영</SectionTitle>
            {f.results.length ? f.results.map((w) => {
              const bad = w.outbreaks.length > 0 || w.coldHours > 0 || w.changes.length > 0;
              return (
                <View key={w.week} style={{ flexDirection: 'row', gap: 8, paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: P.border }}>
                  <T size={11.5} w="bold" style={{ width: 40 }}>{`${w.week}주`}</T>
                  <T size={11} color={P.mute} style={{ width: 40 }}>{md(w.startDate)}</T>
                  <T size={11.5} color={bad ? P.bad : P.accent} style={{ flex: 1 }}>
                    {[w.issueTitle && `${w.issueTitle} → ${w.choiceLabel}`, ...w.outbreaks.map((o) => `${o} 발생`), ...w.changes, ...w.milestones].filter(Boolean).join(' · ') || '순조'}
                  </T>
                  <T size={11} color={P.mute}>{won(w.heatWon)}</T>
                </View>
              );
            }) : <T size={12} color={P.mute}>아직 운영한 주가 없어요.</T>}
          </Card>
        </>
      ) : null}

      {tab === 'compare' ? <Compare plan={f.plan} /> : null}
    </Screen>
  );
}

function Compare({ plan }: { plan: FarmPlan }) {
  const alts: { name: string; p: FarmPlan }[] = [
    { name: '지금 설계', p: plan },
    { name: '임대형으로 먼저', p: { ...plan, mode: 'rent' } },
    { name: '단동 비닐 · 기본 장비', p: { ...plan, mode: 'build', structure: 'single', cover: 'vinyl', level: 0 } },
    { name: '연동 3,300㎡ (온실 지원)', p: { ...plan, mode: 'build', structure: 'multi', area: 3300 } },
  ];
  return (
    <Card>
      <SectionTitle>지금 설계와 비교한 처음 내 돈과 회수 기간</SectionTitle>
      {alts.map(({ name, p }) => {
        const v = investmentOf(p);
        return (
          <View key={name} style={{ flexDirection: 'row', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: P.border, gap: 8 }}>
            <T size={12.5} w="semibold" style={{ flex: 1.3 }}>{name}</T>
            <View style={{ flex: 1 }}><T size={10} color={P.mute}>처음 내 돈</T><T size={13} w="bold">{v.rent ? `연 ${v.rentYear}만` : man(v.own)}</T></View>
            <View style={{ flex: 0.8 }}><T size={10} color={P.mute}>회수</T><T size={13} w="bold">{v.rent ? '-' : `약 ${v.paybackYears.toFixed(1)}년`}</T></View>
          </View>
        );
      })}
      <T size={10.5} color={P.dim} style={{ marginTop: 6 }}>회수 = 처음 내 돈 ÷ 농가 평균 1년 소득. 융자 상환은 넣지 않았어요.</T>
    </Card>
  );
}

function Line({ name, v, strong, color }: { name: string; v: string; strong?: boolean; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: P.border }}>
      <T size={12.5} color={strong ? P.text : P.sub} w={strong ? 'bold' : 'regular'}>{name}</T>
      <T size={12.5} w={strong ? 'bold' : 'semibold'} color={color ?? P.text}>{v}</T>
    </View>
  );
}
