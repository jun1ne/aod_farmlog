/** 1 새 스마트팜 설계 (담당: 최준원) — 고르는 대로 처음 투자비·지원금·내 돈·회수 기간이 바로 바뀜 */
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { CROP_ORDER, CROPS, DEFAULT_PLAN, equipmentOf, investmentOf, man, type FarmPlan } from '@/sim/farm-plan';
import { REGIONS } from '@/sim/regions';
import { useFarm } from '@/sim/store';

import { GreenhouseArt } from './greenhouse-art';
import { Badge, Button, Card, Header, P, Row, Screen, SectionTitle, Segment, T } from './ui';

export default function DesignScreen() {
  const f = useFarm();
  const [plan, setPlan] = useState<FarmPlan>(f.started ? f.plan : DEFAULT_PLAN);
  const set = <K extends keyof FarmPlan>(k: K, v: FarmPlan[K]) => {
    const next = { ...plan, [k]: v };
    if (k === 'crop') {
      const c = CROPS[v as FarmPlan['crop']];
      next.season = c.seasons[0].id;
      if (!c.both) next.method = 'soil';
    }
    if (k === 'structure' && v === 'single') next.cover = 'vinyl';
    setPlan(next);
  };
  const crop = CROPS[plan.crop];
  const inv = investmentOf(plan);
  const rent = plan.mode === 'rent';
  const items = equipmentOf(plan);

  return (
    <Screen
      footer={
        <>
          <Button kind="ghost" label="처음으로" onPress={() => router.back()} />
          <Button
            label={crop.logic ? '이 설계로 운영 시작' : '생육 로직 준비 중'}
            disabled={!crop.logic}
            style={{ flex: 1.6 }}
            onPress={() => {
              f.startFarm(plan);
              router.replace('/setup');
            }}
          />
        </>
      }>
      <Header step="STEP 1 / 4 · 새 스마트팜 설계" title="새 스마트팜 설계" sub="고르는 대로 처음 드는 돈이 바로 바뀌어요" />
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <GreenhouseArt height={190} k={44} state={{ hour: 13, heatOn: false, vent: 0.5, watering: false, curtain: false, prog: 0.6, trusses: [] }} />
      </Card>

      <Card>
        <Row label="지역">
          <Segment
            cols={3}
            value={plan.region}
            onChange={(v) => set('region', v)}
            options={REGIONS.map((r) => ({ value: r.id, label: r.name, sub: r.ready ? '기상청 시간자료' : '데이터 준비 중', disabled: !r.ready }))}
          />
        </Row>
        <Row label="작물">
          <Segment
            cols={3}
            value={plan.crop}
            onChange={(v) => set('crop', v)}
            options={CROP_ORDER.map((id) => ({ value: id, label: CROPS[id].name, sub: CROPS[id].logic ? `밤 ${CROPS[id].night}` : '비용만 계산' }))}
          />
        </Row>
        <Row label="작형">
          <Segment value={plan.season} onChange={(v) => set('season', v)} options={crop.seasons.map((s) => ({ value: s.id, label: s.name, sub: s.note }))} />
        </Row>
        <Row label="방식">
          <Segment value={plan.mode} onChange={(v) => set('mode', v)} options={[{ value: 'build', label: '직접 짓기', sub: '내 땅' }, { value: 'rent', label: '임대형', sub: '지자체 온실' }]} />
        </Row>
        {!rent ? (
          <>
            <Row label="면적">
              <Segment value={plan.area} onChange={(v) => set('area', v)} options={[{ value: 1000, label: '1,000㎡', sub: '약 300평' }, { value: 3300, label: '3,300㎡', sub: '약 1,000평' }]} />
            </Row>
            <Row label="온실">
              <Segment value={plan.structure} onChange={(v) => set('structure', v)} options={[{ value: 'multi', label: '연동' }, { value: 'single', label: '단동' }]} />
            </Row>
            <Row label="피복">
              <Segment value={plan.cover} onChange={(v) => set('cover', v)} options={[{ value: 'vinyl', label: '비닐' }, { value: 'glass', label: '유리', disabled: plan.structure === 'single' }]} />
            </Row>
            <Row label="재배">
              <Segment value={plan.method} onChange={(v) => set('method', v)} options={[{ value: 'soil', label: '토경' }, { value: 'hydro', label: '수경', disabled: !crop.both }]} />
            </Row>
            <Row label="장비">
              <Segment
                cols={3}
                value={plan.level}
                onChange={(v) => set('level', v)}
                options={[{ value: 0, label: '기본', sub: '센서·천창' }, { value: 1, label: '표준', sub: '+커튼·난방' }, { value: 2, label: '고급', sub: '+복합 제어' }]}
              />
            </Row>
          </>
        ) : null}
        {!crop.logic ? <T size={11.5} color={P.warn}>{crop.name}는 생육·병해충 로직을 준비 중이라 비용만 계산해요. 운영은 토마토로 해 볼 수 있어요.</T> : null}
      </Card>

      <Card>
        <SectionTitle right={<Badge>{rent ? '임대' : '직접 짓기'}</Badge>}>처음에 드는 돈</SectionTitle>
        {rent ? (
          <>
            <T size={22} w="bold">연 {inv.rentYear}만 원</T>
            <T size={12} color={P.mute}>임대형 스마트팜 2026 모집 예(보도): 함평 연 12만 원 · 1인 450~500평. 면적은 1,500㎡로 계산</T>
            <T size={12} color={P.sub} style={{ marginTop: 6 }}>1년 경영비 약 {man(inv.opex)} 원 · 농가 평균 소득 약 {man(inv.income)} 원</T>
          </>
        ) : (
          <>
            <T size={24} w="bold">{man(inv.total)} 원</T>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
              <Money name="지원(보조)" v={inv.subsidy} c={P.accent} />
              <Money name="융자" v={inv.loan} c={P.cool} />
              <Money name="내 돈" v={inv.own} c={P.warn} />
            </View>
            <T size={12} color={P.sub} style={{ marginTop: 8 }}>
              농가 평균만큼 벌면 내 돈을 약 {inv.paybackYears.toFixed(1)}년 뒤에 되찾아요 (내 돈 ÷ 1년 소득 {man(inv.income)} 원)
            </T>
            {!inv.houseEligible ? <T size={11} color={P.mute}>온실 신축 지원은 연동 · 3,000㎡ 이상만 받을 수 있어요. 이 설계는 온실 시공비를 모두 내 돈으로 계산했어요.</T> : null}
            {inv.pendingItems.length ? <T size={11} color={P.warn}>{inv.pendingItems.join(', ')} 비용은 근거를 확인 중이라 빠져 있어요.</T> : null}
          </>
        )}
      </Card>

      {!rent ? (
        <Card>
          <SectionTitle>들어가는 장비</SectionTitle>
          <Line name={`온실 시공 (${plan.cover === 'glass' ? '유리' : plan.structure === 'single' ? '단동 비닐' : '연동 비닐'})`} v={inv.house} />
          {items.map((it) => (
            <Line key={it.name} name={it.name + (it.eligible ? '' : ' · 지원 제외')} v={it.price} />
          ))}
          <T size={10.5} color={P.dim} style={{ marginTop: 6 }}>
            근거: 2025 ICT기자재 단가집(중앙값), 2024 농식품사업 시행지침서, 2026 온실 신·개축 공모, 비닐온실 시공비는 농진청 발표(보도)
          </T>
        </Card>
      ) : null}
    </Screen>
  );
}

function Money({ name, v, c }: { name: string; v: number; c: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: P.surface2, borderRadius: 10, padding: 8 }}>
      <T size={10} color={P.mute}>{name}</T>
      <T size={14} w="bold" color={c}>{man(v)}</T>
    </View>
  );
}

function Line({ name, v }: { name: string; v: number | null }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: P.border }}>
      <T size={12} color={P.sub}>{name}</T>
      <T size={12} w="semibold">{v === null ? '[확인 중]' : `${man(v)} 원`}</T>
    </View>
  );
}
