/**
 * 4 창업 판단 리포트 (담당: 최준원) — 화면 시안 "4 창업 판단 리포트" 그대로
 * 판단 카드(처음 내 돈·회수 기간·가장 큰 이유) + 3칸 + 탭(돈 구성 / 운영 결과 / 다른 선택).
 * 운영 결과 탭은 시안에서 "[게임 결과]"로 비워 둔 자리를 실제 운영 기록(store results)으로 채움.
 * 12-14: 돈 구성 탭의 '지원에서 빠지는 것' 대신 "항목별로 받을 수 있는 것" 표 — 시안 "새 리포트 A · 항목별 표".
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { CROPS, equipmentOf, investmentOf, man, PROGRAMS, supportOf, won, type FarmPlan, type Investment, type Program } from '@/sim/farm-plan';
import { md } from '@/sim/greenhouse';
import { regionOf } from '@/sim/regions';
import { rentAreaOf, rentRateOf } from '@/sim/rental';
import { summarizeSeason, type WeekResult } from '@/sim/season';
import { useFarm } from '@/sim/store';

import { Button, P, Screen, T, ThemeToggle, useThemeMode } from './ui';

type Tab = 'money' | 'farm' | 'alt';

const planLine = (p: FarmPlan) =>
  p.mode === 'rent'
    ? `${CROPS[p.crop].name} · ${p.method === 'hydro' ? '수경' : '토경'} · 임대형 ${rentRateOf(p.region).sido} · ${rentAreaOf(p).toLocaleString()}㎡`
    : `${CROPS[p.crop].name} · ${p.method === 'hydro' ? '수경' : '토경'} · ${p.structure === 'multi' ? '연동' : '단동'} ${p.cover === 'glass' ? '유리' : '비닐'} · ${p.ctl === 'complex' ? '복합' : '단순'} 제어${p.heat === 'oil' ? ' + 온풍기' : p.heat === 'hp' ? ' + 히트펌프' : ''} · ${p.area.toLocaleString()}㎡`;

/** 주 한 칸: g 순조 · w 주의 · b 피해 */
function weekMark(w: WeekResult): 'g' | 'w' | 'b' {
  // 12-18: 병해충은 "이번 주 새로 위험 단계에 든 것"만 피해로 (전엔 계속 위험인 병도 매주 피해로 세서 습한 작기는 전부 ×)
  if (w.coldHours > 0 || (w.newOutbreaks ?? []).length || w.changes.some((c) => c.includes('+'))) return 'b';
  if (w.issueTitle || w.hotHours > 0 || w.outbreaks.length || (w.risks[0]?.value ?? 0) >= 40) return 'w';
  return 'g';
}
const MARK_C = { g: '#6FAE48', w: '#E2B33C', b: '#D9654A' };

export default function ReportScreen() {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  useThemeMode();
  const f = useFarm();
  const [tab, setTab] = useState<Tab>('money');
  const plan = f.plan;
  const inv = investmentOf(plan);
  const pay = inv.paybackYears;
  // 판단 기준(게임 설정값): 회수 5년 이하 해 볼 만함 · 20년 이하 신중히 · 그 위 다시 생각
  const tone = inv.rent || pay <= 5 ? 'good' : pay <= 20 ? 'warn' : 'bad';
  const TONE = {
    good: { bg: P.goodBg, bd: P.goodBd, chipBg: P.goodChip, c: P.accent, sub: P.goodSub, label: inv.rent ? '먼저 빌려서 해 보기 좋아요' : '해 볼 만해요' },
    warn: { bg: P.warnBg, bd: P.warnBd, chipBg: P.warnChip, c: P.warn, sub: P.warnSub, label: '신중히 · 회수까지 오래 걸려요' },
    bad: { bg: P.badBg, bd: P.badBd, chipBg: P.badChip, c: P.bad, sub: P.badSub, label: '다시 생각해 보세요 · 회수가 20년 넘게 걸려요' },
  }[tone];
  // 장비 중 보조를 못 받는 몫 (난방기·운영 중 설치 등)
  const noSub = equipmentOf(plan).filter((it) => PROGRAMS[it.program].sub === 0 && (it.price ?? 0) > 0);
  const hp = noSub.reduce((s, it) => s + (it.price ?? 0), 0);

  let reason: React.ReactNode = null;
  if (inv.rent) reason = <>온실·장비는 지자체 것이라 처음 돈은 <T size={12.5} w="bold">{`연 임대료 ${man(inv.rentYear ?? 0)} 원`}</T>뿐이고, 1년 운영비 {man(inv.opex)}은 따로 들어요.</>;
  else if (plan.structure === 'single') reason = <>단동 비규격 온실은 시설 현대화 지원에서 원칙적으로 빠져서 <T size={12.5} w="bold">온실 {man(inv.house)}을 전부 내 돈</T>으로 지어요.</>;
  else if (!inv.houseEligible) reason = <>{plan.area.toLocaleString()}㎡는 온실 신축 지원(0.3ha 이상)에 못 미쳐서 <T size={12.5} w="bold">온실 {man(inv.house)}을 전부 내 돈</T>으로 지어요.</>;
  else if (hp > 0) reason = <>{noSub.map((it) => it.name.replace(/ \d+대$/, '')).join('·')}은 보조에서 빠져서 <T size={12.5} w="bold">{man(hp)}은 보조 없이</T> 사요.</>;
  else reason = <>온실과 장비 대부분이 지원을 받아 <T size={12.5} w="bold">자부담 20%</T>만 내요.</>;

  return (
    <Screen
      footer={
        <>
          <Button kind="ghost" label={f.finished || !f.started ? '다시 설계' : '운영으로'} onPress={() => router.replace(f.finished || !f.started ? '/farm-design' : '/setup')} />
          <Button label="다음 단계 보기" onPress={() => router.push('/next')} style={{ flex: 1.4 }} />
        </>
      }>
      <View style={{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 4, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <T size={11} w="medium" color={P.mute} style={{ letterSpacing: 1 }}>STEP 3 / 4 · 창업 판단 리포트</T>
          <T size={13} color={P.sub} style={{ marginTop: 4 }}>{planLine(plan)}</T>
        </View>
        <ThemeToggle />
      </View>

      <View style={{ marginTop: 10, marginHorizontal: 16, paddingVertical: 18, paddingHorizontal: 16, borderRadius: 18, backgroundColor: TONE.bg, borderWidth: 1, borderColor: TONE.bd }}>
        <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: TONE.chipBg }}>
          <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={TONE.c} strokeWidth={2.4} strokeLinecap="round">
            {tone === 'good' ? <Path d="M5 12l5 5L20 7" /> : <><Path d="M12 3l10 18H2L12 3z" /><Path d="M12 10v5M12 18v.5" /></>}
          </Svg>
          <T size={12} w="bold" color={TONE.c}>{TONE.label}</T>
        </View>
        <T size={21} w="bold" style={{ lineHeight: 28, marginTop: 10, letterSpacing: -0.3 }}>
          {inv.rent ? (
            <>
              처음엔 <T size={21} w="bold" color={TONE.c}>{`연 ${man(inv.rentYear ?? 0)} 원`}</T>으로 시작하고,{'\n'}1년 운영비 <T size={21} w="bold" color={TONE.c}>{man(inv.opex)}</T>을 벌어서 내요
            </>
          ) : (
            <>
              처음 내 돈 <T size={21} w="bold" color={TONE.c}>{`${man(inv.own)} 원`}</T>,{'\n'}투자금 회수 기간 <T size={21} w="bold" color={TONE.c}>{`약 ${pay < 10 ? pay.toFixed(1) : Math.round(pay)}년`}</T>
            </>
          )}
        </T>
        {inv.rent ? null : (
          <T size={12.5} color={TONE.sub} style={{ lineHeight: 19, marginTop: 6 }}>{`농가 평균 소득(1년 ${man(inv.income)})을 매년 모으면 ${pay < 10 ? pay.toFixed(1) : Math.round(pay)}년째에 처음 낸 돈을 다 회수해요(누적 손익분기). 이자·물가는 뺀 단순 계산이에요.`}</T>
        )}
        <T size={12.5} color={TONE.sub} style={{ lineHeight: 19, marginTop: 8 }}>가장 큰 이유: {reason}</T>
      </View>

      <View style={{ marginTop: 10, marginHorizontal: 16, flexDirection: 'row', gap: 6 }}>
        {[
          inv.rent ? { name: '처음 돈', v: `연 ${man(inv.rentYear ?? 0)}`, sub: '임대료 (경작특례 계산)' } : { name: '처음 내 돈', v: man(inv.own), sub: '보조·융자 뺀 금액' },
          { name: '1년 소득', v: man(inv.income), sub: `농가 평균 · 소득률 ${Math.round((inv.income / (inv.income + inv.opex)) * 100)}%` },
          inv.rent ? { name: '1년 운영비', v: man(inv.opex), sub: '소득조사 경영비' } : { name: '투자금 회수 기간', v: `약 ${pay.toFixed(1)}년`, sub: '내 돈 ÷ 1년 소득' },
        ].map((t) => (
          <View key={t.name} style={{ flex: 1, backgroundColor: P.surface, borderWidth: 1, borderColor: P.border, borderRadius: 14, padding: 10 }}>
            <T size={11} color={P.mute}>{t.name}</T>
            <T size={15.5} w="bold" style={{ marginTop: 3, letterSpacing: -0.4 }} numberOfLines={1}>{t.v}</T>
            <T size={10.5} color={P.faint} style={{ marginTop: 2 }}>{t.sub}</T>
          </View>
        ))}
      </View>

      <View accessibilityRole="tablist" style={{ marginTop: 14, marginHorizontal: 16, flexDirection: 'row', gap: 4, padding: 4, backgroundColor: P.surface, borderRadius: 12 }}>
        {([['money', '돈 구성'], ['farm', '운영 결과'], ['alt', '다른 선택']] as [Tab, string][]).map(([id, label]) => (
          <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} onPress={() => setTab(id)} style={{ flex: 1, minHeight: 42, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === id ? P.accent : 'transparent' }}>
            <T size={13} w="bold" color={tab === id ? P.onAccent : P.sub}>{label}</T>
          </Pressable>
        ))}
      </View>

      {tab === 'money' ? <MoneyTab plan={plan} inv={inv} /> : null}
      {tab === 'farm' ? <FarmTab /> : null}
      {tab === 'alt' ? <AltTab plan={plan} inv={inv} /> : null}

      <T size={10} color={P.dim} style={{ paddingTop: 10, paddingHorizontal: 20, lineHeight: 15 }}>
        장비: 2025 ICT기자재 단가집 중앙값 · 커튼: 2024 시행지침 기준단가 · 온풍기: 정부융자지원 농업기계 목록집(2024. 7.) 융자한도 + 부가세 · 온실: 2026 온실신축 지침 기준단가(비닐 ㎡당 7.5만·유리 30만) · 온실 신축 지원: 2026 스마트팜 온실 신·개축 공모 · 온실 기록: 농촌진흥청 스마트팜 현장 농가 대표 4곳(2023~24 따뜻한 겨울 기준) · 난방부하계수: 농사로 피복자재별 열절감 표 · 소득: 2024 농산물소득조사 · 임대료: 고른 곳 시·군 입주자 모집 공고
      </T>
    </Screen>
  );
}

function Panel({ children, dashed }: { children: React.ReactNode; dashed?: boolean }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  return (
    <View style={{ marginTop: 10, marginHorizontal: 16, paddingVertical: 14, paddingHorizontal: 16, backgroundColor: P.surface, borderWidth: 1, borderStyle: dashed ? 'dashed' : 'solid', borderColor: dashed ? P.goodBd : P.border, borderRadius: 16 }}>
      {children}
    </View>
  );
}

function MoneyTab({ plan, inv }: { plan: FarmPlan; inv: Investment }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  if (inv.rent) {
    return (
      <Panel>
        <T size={14} w="bold">임대형으로 시작하면</T>
        {[
          ['연 임대료', `${man(inv.rentYear ?? 0)} 원`],
          ['1년 운영비 (소득조사 경영비)', `${man(inv.opex)} 원`],
          ['농가 평균 1년 소득', `${man(inv.income)} 원`],
        ].map(([k, v]) => (
          <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
            <T size={12.5} color={P.sub}>{k}</T>
            <T size={12.5} w="bold">{v}</T>
          </View>
        ))}
        <T size={12} color={P.sub} style={{ lineHeight: 18, marginTop: 12 }}>임대 기간(보통 3년)이 끝나면 내 온실을 지을지 다시 판단해요. 다른 선택 탭에서 직접 짓는 경우와 비교해 보세요.</T>
      </Panel>
    );
  }
  const W = (v: number) => `${((v / inv.total) * 100).toFixed(1)}%` as `${number}%`;
  const subX = inv.total - inv.subsidy, loanX = subX - inv.loan;
  const fall = [
    { label: '총 투자 (온실 + 장비)', v: man(inv.total), x: '0%' as const, w: '100%' as const, c: '#5E7A62', strong: false },
    { label: '− 정부·지자체 보조', v: `−${man(inv.subsidy)}`, x: W(subX), w: W(inv.subsidy), c: '#6FAE48', strong: false },
    { label: '− 융자 (나중에 갚음)', v: `−${man(inv.loan)}`, x: W(loanX), w: W(inv.loan), c: '#3E9BD6', strong: false },
    { label: '= 처음 내 돈', v: man(inv.own), x: '0%' as const, w: W(inv.own), c: '#D9792E', strong: true },
  ];
  // 항목별 표 (시안 "새 리포트 A"): 온실 + 고른 장비, 줄마다 신청하는 지원사업과 보조·융자
  const TAG: Record<Program | 'house', { bg: string; fg: string }> = {
    ict: { bg: P.goodChip, fg: P.accent }, mod: { bg: P.goodChip, fg: P.accent }, eng: { bg: P.goodChip, fg: P.accent }, house: { bg: P.goodChip, fg: P.accent },
    eff: { bg: P.warnChip, fg: P.warn }, loan: { bg: P.surface2, fg: P.cool }, none: { bg: P.badChip, fg: P.bad }, mid: { bg: P.badChip, fg: P.bad },
  };
  const houseSub = inv.houseEligible ? Math.min(inv.house, (plan.cover === 'glass' ? 30 : 7.5) * plan.area) : 0;
  const rows = [
    {
      name: `온실 (${plan.structure === 'multi' ? '연동' : '단동'} ${plan.cover === 'glass' ? '유리' : '비닐'})`, src: `㎡당 ${plan.cover === 'glass' ? '30만' : '7.5만'}`, price: man(inv.house),
      tag: inv.houseEligible ? '온실 신축' : '지원 없음', k: (inv.houseEligible ? 'house' : 'none') as Program | 'house',
      what: inv.houseEligible ? `보조 ${man(houseSub * 0.5)} · 융자 ${man(houseSub * 0.3)}` : plan.structure === 'single' ? '단동 비규격은 원칙적으로 지원 제외' : '온실 신축 지원은 3,000㎡부터',
    },
    ...equipmentOf(plan).map((it) => {
      const sp = supportOf(it), pr = PROGRAMS[it.program];
      const what = it.price === null ? '가격 근거 확인 중'
        : pr.sub ? `보조 ${man(sp.sub)} · 융자 ${man(sp.loan)}`
        : it.program === 'loan' ? `지원 없음 · 농기계 융자 ${man(sp.loan)}까지`
        : it.program === 'mid' ? (it.loanCap ? `지원 없음 · 농기계 융자 ${man(sp.loan)}까지` : '설계 때 넣었다면 지원받을 수 있었어요')
        : it.note ?? '';
      return { name: it.name, src: it.src, price: it.price === null ? '[확인 중]' : man(it.price), tag: pr.tag, k: it.program as Program | 'house', what };
    }),
  ];
  return (
    <>
      <Panel>
        <T size={14} w="bold">총 투자에서 내 돈이 되기까지</T>
        <View style={{ gap: 10, marginTop: 12 }}>
          {fall.map((r) => (
            <View key={r.label}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T size={12.5} w={r.strong ? 'bold' : 'medium'} color={r.strong ? P.text : P.sub}>{r.label}</T>
                <T size={12.5} w={r.strong ? 'bold' : 'medium'}>{r.v}</T>
              </View>
              <View style={{ height: 14, marginTop: 4, backgroundColor: P.bg, borderRadius: 4, overflow: 'hidden' }}>
                <View style={{ position: 'absolute', left: r.x, width: r.w, top: 0, bottom: 0, backgroundColor: r.c, borderRadius: 4 }} />
              </View>
            </View>
          ))}
        </View>
        <T size={12} color={P.sub} style={{ lineHeight: 18, marginTop: 12 }}>{`융자 ${man(inv.loan)}은 2% 이자로 3년 뒤부터 7년 동안 갚아요.`}</T>
      </Panel>
      <Panel>
        <T size={14} w="bold">항목별로 받을 수 있는 것</T>
        <T size={11} color={P.mute} style={{ marginTop: 2 }}>가격은 전부 내 돈 기준 · 태그는 신청하는 지원사업</T>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, paddingBottom: 5, borderBottomWidth: 1, borderBottomColor: P.border }}>
          <T size={10.5} color={P.faint} style={{ flex: 1.2 }}>항목</T>
          <T size={10.5} color={P.faint} style={{ flex: 0.75, textAlign: 'right' }}>가격</T>
          <T size={10.5} color={P.faint} style={{ flex: 1.55 }}>받을 수 있는 것</T>
        </View>
        {rows.map((r) => (
          <View key={r.name} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: P.track }}>
            <View style={{ flex: 1.2 }}>
              <T size={12.5} w="bold">{r.name}</T>
              <T size={10} color={P.faint} style={{ lineHeight: 13, marginTop: 1 }}>{r.src}</T>
            </View>
            <T size={12.5} w="medium" style={{ flex: 0.75, textAlign: 'right' }}>{r.price}</T>
            <View style={{ flex: 1.55, gap: 3, alignItems: 'flex-start' }}>
              <View style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, backgroundColor: TAG[r.k].bg }}>
                <T size={10} w="bold" color={TAG[r.k].fg}>{r.tag}</T>
              </View>
              {r.what ? <T size={10.5} color={P.sub} style={{ lineHeight: 14 }}>{r.what}</T> : null}
            </View>
          </View>
        ))}
        <View style={{ gap: 4, marginTop: 10 }}>
          {[
            ['전부 내 돈이면', man(inv.total), P.text],
            ['− 받을 수 있는 보조', `−${man(inv.subsidy)}`, P.good],
            ['− 빌릴 수 있는 융자 (나중에 갚음)', `−${man(inv.loan)}`, P.cool],
          ].map(([k, v, c]) => (
            <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T size={12.5} color={P.sub}>{k}</T>
              <T size={12.5} w="bold" color={c}>{v}</T>
            </View>
          ))}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2, paddingTop: 6, borderTopWidth: 1, borderTopColor: P.border }}>
            <T size={14} w="bold">= 처음 내 돈</T>
            <T size={14} w="bold" color={P.heat}>{man(inv.own)}</T>
          </View>
        </View>
        {inv.pendingItems.length ? <T size={11} color={P.mute} style={{ marginTop: 6 }}>{`${inv.pendingItems.join('·')} 가격은 근거를 찾는 중이라 합계에서 빠져 있어요.`}</T> : null}
      </Panel>
      <T size={10} color={P.faint} style={{ lineHeight: 14, marginHorizontal: 20, marginTop: 8 }}>지원 비율: 2024 농식품사업 시행지침(시설원예 ICT·현대화·에너지 절감 보조 55%·융자 25% / 공기열 냉난방 보조 60%·융자 30%) · 융자는 연 2%, 3년 거치 7년 상환</T>
    </>
  );
}

function FarmTab() {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  const f = useFarm();
  const plan = f.plan;
  const sum = summarizeSeason(plan, f.core, f.results);
  const nW = Math.max(1, f.results.length);
  const inv = investmentOf(plan);
  const marks = f.results.map(weekMark);
  const moments = f.results
    .filter((w) => weekMark(w) !== 'g')
    .map((w) => {
      const m = weekMark(w);
      const title = w.issueTitle
        ? `${w.issueTitle} · ${w.choiceLabel ?? '대응 안 함'}`
        : (w.newOutbreaks ?? []).length ? `${(w.newOutbreaks ?? []).join('·')} 발생`
        : w.outbreaks.length ? `${w.outbreaks.join('·')} 계속 위험`
        : w.coldHours > 0 ? `밤 저온 · ${w.coldHours}시간 생육 멈춤`
        : w.changes.length ? w.changes.join(' · ')
        : w.hotHours > 0 ? `낮 고온 ${w.hotHours}시간` : `${w.risks[0]?.name ?? '병해충'} 위험 ${w.risks[0]?.value ?? ''}`;
      const body = `${md(w.startDate)}~ · 내 온실 최저 ${w.minTemp.toFixed(1)}℃ · 최고 ${w.maxTemp.toFixed(1)}℃ · 난방비 ${won(w.heatWon)}${w.pestCost ? ` · 방제 ${won(w.pestCost)}` : ''}`;
      return { w: `${w.week}주차`, c: MARK_C[m], title, body, bad: m === 'b' };
    })
    .sort((a, b) => Number(b.bad) - Number(a.bad))
    .slice(0, 3);
  const hydro = plan.method === 'hydro';
  const area = inv.rent ? (inv.rentArea ?? 1000) : plan.area;
  return (
    <>
      <Panel>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <T size={14} w="bold">{`${f.totalWeeks}주 운영 한눈에`}</T>
          <T size={10.5} color={P.mute}>{f.finished ? '작기 끝' : `${f.results.length}주까지 진행`}</T>
        </View>
        <T size={11} color={P.warn} style={{ marginTop: 4 }}>{`${regionOf(plan.region).name} 농가 2023~24 기록 · 세 해 중 가장 따뜻한 겨울 기준이라 난방비가 평년보다 적게 나올 수 있어요`}</T>
        <View style={{ flexDirection: 'row', gap: 3, marginTop: 12 }}>
          {Array.from({ length: f.totalWeeks }, (_, i) => {
            const m = marks[i];
            return (
              <View key={i} style={{ flex: 1, alignItems: 'center', gap: 3 }}>
                <View style={{ width: '100%', height: 30, borderRadius: 4, backgroundColor: m ? MARK_C[m] : P.track, alignItems: 'center', justifyContent: 'center' }}>
                  <T size={10} w="bold" color={P.ink}>{m === 'w' ? '!' : m === 'b' ? '×' : ''}</T>
                </View>
                <T size={9} color={P.faint}>{i + 1}</T>
              </View>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 8 }}>
          {([['g', '순조'], ['w', '! 주의'], ['b', '× 피해']] as const).map(([k, l]) => (
            <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: MARK_C[k] }} />
              <T size={11} color={P.sub}>{l}</T>
            </View>
          ))}
        </View>
        <View style={{ gap: 8, marginTop: 14 }}>
          {moments.length ? moments.map((m) => (
            <View key={m.w} style={{ flexDirection: 'row', gap: 10, padding: 10, backgroundColor: P.bg, borderRadius: 12 }}>
              <T size={11} w="bold" color={m.c} style={{ width: 38 }}>{m.w}</T>
              <View style={{ flex: 1 }}>
                <T size={13} w="bold">{m.title}</T>
                <T size={11.5} color={P.mute} style={{ marginTop: 2 }}>{m.body}</T>
              </View>
            </View>
          )) : <T size={12} color={P.mute}>{f.results.length ? '지금까지 큰 일 없이 순조로웠어요.' : '아직 운영한 주가 없어요.'}</T>}
        </View>
      </Panel>
      <Panel dashed>
        <T size={14} w="bold">내 결과 vs 실제 농가 평균</T>
        <View style={{ gap: 10, marginTop: 10 }}>
          {plan.crop === 'tomato' ? <VsRow k="수량 (10a)" mine={f.finished ? `${sum.kgPer10a.toLocaleString()}kg` : '작기 끝에'} avg={`${sum.potentialKgPer10a.toLocaleString()}kg`} /> : null}
          <VsRow k="수확률" mine={f.finished ? `${sum.harvestPct}%` : '작기 끝에'} avg="피해 없을 때 100%" />
          <VsRow k={`운영비 (${nW}주 · ${area.toLocaleString()}㎡)`} mine={won(sum.opexWon)} avg={`경영비 ${nW}주 몫 ${man(inv.opex * nW / 52)}`} />
          <VsRow k="방제·위기 대응비" mine={won(sum.otherWon)} avg="농약비는 경영비에 포함" />
          <VsRow k="예상 매출 (이번 작기)" mine={f.finished ? won(sum.revenueWon) : '작기 끝에'} avg={`총수입 ${nW}주 몫 ${man((inv.income + inv.opex) * nW / 52)}`} />
          <VsRow k="내 소득 = 매출 − 운영비 − 대응비" mine={f.finished ? won(sum.revenueWon - sum.opexWon - sum.otherWon) : '작기 끝에'} avg={`소득 ${nW}주 몫 ${man(inv.income * nW / 52)}`} />
        </View>
        <View style={{ gap: 4, marginTop: 12, padding: 10, borderRadius: 12, backgroundColor: P.bg }}>
          <T size={12.5} w="bold">내 운영비 항목별 (지금까지)</T>
          {sum.opexParts.map((p) => (
            <View key={p.key} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T size={12} color={P.sub}>{p.label}</T>
              <T size={12} w="bold">{won(p.won)}</T>
            </View>
          ))}
          <T size={10.5} color={P.faint} style={{ marginTop: 4, lineHeight: 15 }}>난방·장비 전기·CO2 연료는 매주 설정값·날씨로 계산(소비전력: 2025 ICT 기자재 단가집, 농사용 전기 65.9원/kWh). 비료·자재·모종·수리·인건비 등은 2024 소득조사 경영비 × 길잡이 표 1-4(2016) 비중의 주 몫. 시설 상각은 처음 투자금으로 따로 셈해요.</T>
        </View>
        <T size={11} color={P.mute} style={{ marginTop: 10, lineHeight: 16 }}>
          {`수량 기준: 농촌진흥청 스마트팜 현장 농가 15작기 중간(포기당 화방 하나 0.268kg)을 실제 농부처럼 관리했을 때 수확률 78%로 나눈 0.344kg × 이번 작기 화방 수 × 이 지역 대표 농가 재식밀도. 내 수량 = 기준 × 수확률 (78%면 중간 농가 수준), 매출 = 수량 × 수확 달 KAMIS 2025 시세. 경영비·소득: 2024 농산물소득조사 시설 ${CROPS[plan.crop].name}(${hydro ? '수경' : '토경'}), 1년`}
        </T>
      </Panel>
    </>
  );
}

function VsRow({ k, mine, avg }: { k: string; mine: string; avg: string }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
      <T size={12.5} color={P.sub} style={{ flex: 1 }}>{k}</T>
      <T size={12.5}>
        <T size={12.5} w="bold" color={P.accent}>{mine}</T>
        <T size={12.5} color={P.dim}>{'  vs  '}</T>
        <T size={12.5} w="bold">{avg}</T>
      </T>
    </View>
  );
}

function AltTab({ plan, inv }: { plan: FarmPlan; inv: Investment }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  const crop = CROPS[plan.crop];
  const own = (p: FarmPlan) => { const v = investmentOf(p); return v.rent ? v.opex + (v.rentYear ?? 0) : v.own; };
  const base: FarmPlan = plan.mode === 'rent' ? { ...plan, mode: 'build' } : plan;
  const alts: { title: string; p: FarmPlan; note: string; rent?: boolean }[] = [{ title: '지금 설계', p: plan, note: planLine(plan).split(' · ').slice(2).join(' · ') }];
  if (plan.mode === 'rent') alts.push({ title: '직접 짓기 (연동 1,000㎡)', p: { ...base, area: 1000, structure: 'multi' }, note: '온실을 내 돈으로 지음' });
  alts.push(base.area === 1000
    ? { title: '3,300㎡로 넓히기', p: { ...base, area: 3300, structure: 'multi' }, note: '온실 신축 지원 받음' }
    : { title: '1,000㎡로 줄이기', p: { ...base, area: 1000 }, note: '온실 지원은 못 받음' });
  if (crop.both) alts.push(base.method === 'soil'
    ? { title: '수경으로 바꾸기', p: { ...base, method: 'hydro' }, note: '배지·베드 값 빠짐' }
    : { title: '토경으로 바꾸기', p: { ...base, method: 'soil' }, note: '양액기 대신 관수관비기' });
  if (plan.mode !== 'rent') alts.push({ title: '임대형으로 시작', p: { ...plan, mode: 'rent' }, note: '임대료 + 1년 운영비', rent: true });
  const rows = alts.map((a) => { const v = investmentOf(a.p); return { ...a, own: own(a.p), pay: v.rent ? null : v.paybackYears }; });
  const now = rows[0].own;
  const min = Math.min(...rows.map((r) => r.own));
  return (
    <Panel>
      <T size={14} w="bold">이렇게 바꾸면</T>
      <T size={11.5} color={P.mute} style={{ marginTop: 2 }}>지금 설계와 비교한 처음 내 돈과 회수 기간</T>
      <View style={{ gap: 8, marginTop: 12 }}>
        {rows.map((r, i) => {
          const best = r.own === min;
          return (
            <View key={r.title} style={{ padding: 12, backgroundColor: P.bg, borderRadius: 12, borderWidth: 1, borderColor: best ? P.goodBd : P.border }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <T size={13.5} w="bold">{r.title}</T>
                {best ? <View style={{ backgroundColor: P.accent, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5 }}><T size={10} w="bold" color={P.onAccent}>처음 돈 가장 적음</T></View> : null}
              </View>
              <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
                <View style={{ flex: 1 }}>
                  <T size={10.5} color={P.mute}>처음 내 돈</T>
                  <T size={15} w="bold">{man(r.own)}</T>
                  <T size={11} color={i === 0 ? P.mute : r.own > now ? P.bad : P.accent}>{i === 0 ? '기준' : `${r.own > now ? '+' : '−'}${man(Math.abs(r.own - now))}`}</T>
                </View>
                <View style={{ flex: 1 }}>
                  <T size={10.5} color={P.mute}>회수 (농가 평균)</T>
                  <T size={15} w="bold">{r.pay == null ? '해당 없음' : `약 ${r.pay.toFixed(1)}년`}</T>
                  <T size={11} color={P.mute}>{r.note}</T>
                </View>
              </View>
            </View>
          );
        })}
      </View>
      {inv.rent ? null : <T size={10.5} color={P.dim} style={{ marginTop: 8 }}>임대형의 처음 돈 = 연 임대료 + 1년 운영비(소득조사 경영비)</T>}
    </Panel>
  );
}
