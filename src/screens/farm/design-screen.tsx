/**
 * 1 새 스마트팜 설계 (담당: 최준원) — 화면 시안 "1 새 스마트팜 설계" 그대로
 * 고르는 대로 온실이 다시 솟아오르고 장비가 내려앉으며, 아래 패널의 처음 투자비·내 돈이 바로 바뀜.
 * 시안에 없던 "지역" 줄은 작물 다음에 둠 — 지역은 작물별 대표 농가라 작물이 늘면 지역도 바뀜(12-16 서우님). 12-15: 농진청 대표 농가 4곳(광주·사천·김제·철원), "작형" 대신 그 농가의 실제 "작기".
 * 12-14: '장비' 줄(기본·표준·고급) 대신 지원사업별 카드 넷(equip-cards.tsx)과 합계 패널 — 시안 "새 설계 A · 사업별 카드".
 */
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { CROP_ORDER, CROPS, DEFAULT_PLAN, equipInfo, investmentOf, man, type EquipKey, type FarmPlan } from '@/sim/farm-plan';
import { farmOf, REGIONS, regionOf } from '@/sim/regions';
import { seasonData } from '@/sim/season';
import { useFarm } from '@/sim/store';
import { useGame } from '@/screens/game-store';

import { DesignArt } from './design-art';
import { EquipCards } from './equip-cards';
import { Button, P, Screen, T, useThemeMode } from './ui';

/** 시간(초). key가 바뀌면 0부터 */
function useSince(key: number) {
  const [t, setT] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const id = setInterval(() => setT((Date.now() - start) / 1000), 40);
    return () => {
      clearInterval(id);
      setT(0);
    };
  }, [key]);
  return t;
}

type Opt = { label: string; sub: string; on: boolean; pick: () => void; off?: boolean };

function OptionRow({ label, opts }: { label: string; opts: Opt[] }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ width: 40 }}>
        <T size={12} w="bold" color={P.sub}>{label}</T>
      </View>
      <View style={{ flex: 1, flexDirection: 'row', gap: 3, backgroundColor: P.surface, borderRadius: 11, padding: 3 }}>
        {opts.map((o) => (
          <Pressable
            key={o.label}
            accessibilityRole="radio"
            accessibilityState={{ selected: o.on, disabled: !!o.off }}
            onPress={o.pick}
            style={{ flex: 1, minHeight: 40, borderRadius: 8, backgroundColor: o.on ? P.accent : 'transparent', alignItems: 'center', justifyContent: 'center', paddingVertical: 2, paddingHorizontal: 4 }}>
            <T size={13} w="bold" color={o.on ? P.onAccent : o.off ? P.offText : P.sub} style={{ lineHeight: 15 }} numberOfLines={1}>{o.label}</T>
            <T size={10} color={o.on ? P.onAccent : o.off ? P.offText : P.sub} style={{ lineHeight: 12, opacity: 0.75, textAlign: 'center' }} numberOfLines={2}>{o.sub}</T>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** 작기: 토마토는 고른 지역 대표 농가의 실제 작기(광주 둘, 나머지 하나), 다른 작물은 소득조사용 작형 */
const seasonsOf = (p: FarmPlan) =>
  p.crop === 'tomato'
    ? farmOf(p.region).crops.map((c, i) => ({
        id: String(i),
        name: c.label,
        // 주 수 = 실제로 진행하는 주(엔진 작기 달력, 기록 끝에서 자름). 12-18: 전엔 기록 길이로 세서 하반기 21주·상반기 24주로 나옴
        note: `${Number(c.plant.slice(5, 7))}/${Number(c.plant.slice(8, 10))} 정식 · ${seasonData({ ...p, season: String(i) }).weeks.length}주`,
      }))
    : CROPS[p.crop].seasons;

const target0 = (p: FarmPlan) => (p.mode === 'rent' ? 0 : investmentOf(p).total);

export default function DesignScreen() {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  useThemeMode();
  const f = useFarm();
  const game = useGame();
  const { width } = useWindowDimensions();
  const artW = Math.min(width, 480);
  const [plan, setPlanState] = useState<FarmPlan>(f.started ? f.plan : DEFAULT_PLAN);
  // 온실을 다시 세울 때마다 1씩 늘림 → 솟아오르기·장비 내려앉기가 처음부터
  const [build, setBuild] = useState(0);
  const t = useSince(build);
  const [toast, setToast] = useState<{ text: string; n: number } | null>(null);
  const toastT = useSince(toast?.n ?? -1);

  const say = (text: string) => setToast((prev) => ({ text, n: (prev?.n ?? 0) + 1 }));
  const rebuild = (next: FarmPlan, msg: string) => {
    setPlanState(next);
    setBuild((b) => b + 1);
    say(msg);
  };
  const set = <K extends keyof FarmPlan>(key: K, val: FarmPlan[K]) => {
    if (plan[key] === val) return;
    const next = { ...plan, [key]: val } as FarmPlan;
    if (key === 'crop') {
      const c = CROPS[val as FarmPlan['crop']];
      next.season = seasonsOf(next)[0].id;
      if (!c.both) next.method = 'soil';
      setPlanState(next);
      return say(`${c.name} · 밤 적온 ${c.night}`);
    }
    if (key === 'mode') return rebuild(next, val === 'rent' ? '지자체 임대 온실로 바꾸는 중' : '내 땅에 직접 짓는 중');
    if (key === 'area') return rebuild(next, val === 1000 ? '1,000㎡ (약 300평)' : '3,300㎡ (약 1,000평) · 온실 지원 최소 규모 이상');
    if (key === 'structure') {
      if (val === 'single' && plan.cover === 'glass') next.cover = 'vinyl';
      return rebuild(next, val === 'single' ? '단동 온실을 세우는 중' : '연동 온실을 세우는 중');
    }
    if (key === 'cover') return rebuild(next, val === 'glass' ? '유리온실 · 벤로형 지붕' : '비닐 피복 · 아치형 지붕');
    if (key === 'method') { setPlanState(next); return say(val === 'hydro' ? '수경 · 배지 베드와 양액기' : '토경 · 흙 두둑과 점적 관수'); }
    if (key === 'ctl') { setPlanState(next); return say(val === 'simple' ? '단순 제어 · 센서 하나가 장비 하나를' : '복합 환경관리 · 여러 센서를 함께 판단'); }
    if (key === 'heat') { setPlanState(next); return say(val === 'none' ? '난방 없이 키워요' : val === 'oil' ? '등유 온풍기' : '공기열 히트펌프 + 보조 온풍기'); }
    if (key === 'curtain') { setPlanState(next); return say(val === 'none' ? '보온커튼 뺌' : val === 'pe1' ? '보온커튼 1층 · 열 30% 덜 잃음' : '보온커튼 2층 · 열 65% 덜 잃음'); }
    if (key === 'season') {
      const sn = seasonsOf(plan).find((x) => x.id === val);
      setPlanState(next);
      return say(`${sn?.name} · ${sn?.note}`);
    }
    if (key === 'region') {
      next.season = seasonsOf(next)[0].id;
      setPlanState(next);
      return say(`${regionOf(val as string).name} · 완숙토마토 대표 농가 기록`);
    }
    setPlanState(next);
  };

  const rent = plan.mode === 'rent';
  const crop = CROPS[plan.crop];
  const inv = investmentOf(plan);
  const toggle = (k: EquipKey) => {
    const on = !plan.equip[k];
    setPlanState({ ...plan, equip: { ...plan.equip, [k]: on } });
    say(`${equipInfo(plan, k).name} ${on ? '넣음' : '뺌'}`);
  };
  const needHeat = !rent && (plan.heat === null || plan.heat === 'none');
  const glass = !rent && plan.cover === 'glass';
  const hydro = plan.method === 'hydro';

  // 합계 숫자가 새 값으로 굴러가듯 바뀜 (시안 tween): 앞의 값에서 새 값으로 0.5초
  const [tween, setTween] = useState({ from: target0(plan), to: target0(plan), key: 0 });
  const target = rent ? 0 : inv.total;
  // 렌더 중에 이전 값과 비교해 바꾸는 React 권장 방식 (effect 안 setState 피함)
  if (tween.to !== target) setTween({ from: tween.to, to: target, key: tween.key + 1 });
  const tweenT = useSince(tween.key);
  const shown = tween.from + (tween.to - tween.from) * (1 - Math.pow(1 - Math.min(1, tweenT / 0.5), 3));

  const opt = (label: string, sub: string, on: boolean, pick: () => void, off?: boolean): Opt => ({ label, sub, on, off, pick });
  const rows: { label: string; opts: Opt[] }[] = [
    { label: '방식', opts: [opt('직접 짓기', '내 땅에 새로', !rent, () => set('mode', 'build')), opt('임대형', '지자체 온실 빌리기', rent, () => set('mode', 'rent'))] },
    { label: '작물', opts: CROP_ORDER.map((id) => opt(CROPS[id].name.replace('방울토마토', '방울'), CROPS[id].logic ? '생육 계산' : '돈·난방', plan.crop === id, () => set('crop', id))) },
    { label: '지역', opts: REGIONS.map((r) => opt(r.name.split(' ').at(-1) ?? r.name, r.name.split(' ')[0], plan.region === r.id, () => (r.ready ? set('region', r.id) : say(`${r.name} 기상 자료는 준비 중이에요`)), !r.ready)) },
  ];
  if (!rent) {
    rows.push({ label: '면적', opts: [opt('1,000㎡', '약 300평', plan.area === 1000, () => set('area', 1000)), opt('3,300㎡', '약 1,000평', plan.area === 3300, () => set('area', 3300))] });
    rows.push({ label: '온실', opts: [opt('단동', '㎡당 7.5만', plan.structure === 'single', () => set('structure', 'single')), opt('연동', '㎡당 7.5만', plan.structure === 'multi', () => set('structure', 'multi'))] });
    rows.push({ label: '피복', opts: [opt('비닐', '아치형', !glass, () => set('cover', 'vinyl')), opt('유리', plan.structure === 'single' ? '연동만 가능' : '㎡당 30만', glass, () => (plan.structure === 'single' ? say('유리온실은 연동으로만 지어요') : set('cover', 'glass')), plan.structure === 'single')] });
  }
  rows.push({
    label: '재배',
    opts: crop.both
      ? [opt('토경', '흙에 심기', !hydro, () => set('method', 'soil')), opt('수경', '배지 + 양액', hydro, () => set('method', 'hydro'))]
      : [opt('구분 없음', '소득조사에 토경·수경 구분 없음', true, () => {})],
  });
  rows.push({ label: '작기', opts: seasonsOf(plan).map((sn) => opt(sn.name, sn.note, plan.season === sn.id, () => set('season', sn.id))) });

  const warns: { text: string; color: string }[] = [
    { text: `${crop.name} · 밤 적온 ${crop.night} · 농가 평균 1년 소득 ${man(inv.income)}${rent ? ' (1,000㎡당)' : ''}${crop.logic ? '' : ' · 생육 계산은 토마토만 있어 돈·난방만 계산'}`, color: P.sub },
  ];
  if (!rent && plan.structure === 'single') warns.push({ text: '단동 비규격 온실은 시설 현대화 지원에서 원칙적으로 빠져요 · 시·군이 작물 보고 판단', color: P.warn });
  else if (!rent && plan.area < 3000) warns.push({ text: '온실 신축 지원은 0.3ha(3,000㎡) 이상부터 · 지금은 온실을 내 돈으로 지어요', color: P.warn });
  else if (!rent) warns.push({ text: `온실 신축 지원 대상 · 사업단가(${glass ? '유리 ㎡당 30만' : '비닐 ㎡당 7.5만'})까지 50% 보조`, color: P.accent });

  const toastOp = toast ? (toastT < 0.22 ? toastT / 0.22 : toastT < 1.45 ? 1 : Math.max(0, 1 - (toastT - 1.45) / 0.35)) : 0;

  return (
    <Screen
      footer={
        <View style={{ flex: 1, gap: 8 }}>
          <View style={{ paddingVertical: 10, paddingHorizontal: 14, backgroundColor: P.surface, borderWidth: 1, borderColor: P.border, borderRadius: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <T size={11} color={P.mute}>{rent ? '처음 투자 (임대)' : `전부 내 돈으로 지으면 (${plan.area.toLocaleString()}㎡)`}</T>
              <T size={22} w="bold">{rent ? '0원' : `${man(shown)} 원`}</T>
            </View>
            <T size={11} color={P.mute} style={{ marginTop: 2 }}>{rent ? '면적·연 임대료는 다음 화면에서 계산' : `온실 ${man(inv.house)} + 장비 ${man(inv.equip)}`}</T>
            {!rent ? (
              <>
                <View style={{ height: 1, backgroundColor: P.border, marginVertical: 8 }} />
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <T size={12} color={P.sub}>받을 수 있는 보조 (최대)</T>
                  <T size={12} w="bold" color={P.good}>{`−${man(inv.subsidy)}`}</T>
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 3 }}>
                  <T size={12} color={P.sub}>빌릴 수 있는 융자 (갚는 돈)</T>
                  <T size={12} w="bold" color={P.cool}>{`−${man(inv.loan)}`}</T>
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
                  <T size={13} w="bold">처음 내 돈</T>
                  <T size={13} w="bold" color={P.accent}>{man(inv.own)}</T>
                </View>
              </>
            ) : null}
          </View>
          <Button
            label={!crop.logic ? '생육 계산은 토마토만 있어요' : rent ? '임대료 계산·공고 보기  →' : needHeat ? '난방기를 골라 주세요' : '이 온실로 운영 시작  →'}
            disabled={!crop.logic || needHeat}
            style={{ flex: 0, minHeight: 52 }}
            onPress={() => {
              if (rent) {
                f.setPlan(plan);
                return router.push('/rent-pick');
              }
              f.startFarm(plan);
              game.collect(['단순 제어와 복합 환경제어']);
              router.replace('/setup');
            }}
          />
        </View>
      }>
      <View style={{ paddingTop: 14, paddingHorizontal: 20, paddingBottom: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View>
          <T size={11} w="medium" color={P.mute} style={{ letterSpacing: 1 }}>{`STEP 1 / 4 · ${regionOf(plan.region).name}`}</T>
          <T size={21} w="bold">새 스마트팜 설계</T>
        </View>
        <Pressable onPress={() => router.replace('/')} style={{ paddingVertical: 6 }}>
          <T size={12} color={P.mute}>처음으로</T>
        </Pressable>
      </View>

      <View style={{ width: artW, alignSelf: 'center' }}>
        <DesignArt plan={plan} t={t} equipT={t - 0.95} width={artW} />
        {rent ? (
          <View style={{ position: 'absolute', right: 12, bottom: 12, backgroundColor: '#E8DFC6', borderRadius: 6, paddingHorizontal: 9, paddingVertical: 4, opacity: Math.max(0, Math.min(1, (t - 0.9) / 0.5)) }}>
            <T size={11} w="bold" color="#4A3F2A">임대 · 지자체 소유</T>
          </View>
        ) : null}
        {toast && toastOp > 0 ? (
          <View style={{ position: 'absolute', top: 10, left: 0, right: 0, alignItems: 'center', opacity: toastOp }}>
            <View style={{ backgroundColor: P.overlay, borderWidth: 1, borderColor: P.border2, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 }}>
              <T size={12} w="medium">{toast.text}</T>
            </View>
          </View>
        ) : null}
      </View>

      <View style={{ paddingTop: 10, paddingHorizontal: 16, gap: 6 }}>
        {rows.map((r) => <OptionRow key={r.label} label={r.label} opts={r.opts} />)}

        {rent ? (
          <>
            <View style={{ backgroundColor: P.surface, borderWidth: 1, borderColor: P.border, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 }}>
              <T size={12} color={P.sub} style={{ lineHeight: 19 }}>
                지자체가 지은 연동 온실을 빌려요. 온실·장비는 지자체가 정하고,{' '}
                <T size={12} w="bold" style={{ lineHeight: 19 }}>작물·자재·전기·수도 비용은 내가</T> 내요.
              </T>
            </View>
            <View style={{ backgroundColor: P.surface, borderWidth: 1, borderColor: P.border, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 }}>
              <T size={12} color={P.sub} style={{ lineHeight: 19 }}>
                다음 화면에서 지역·면적을 고르면 <T size={12} w="bold" style={{ lineHeight: 19 }}>시행지침 식으로 임대료를 계산</T>하고, 실제 모집 공고와 견줘 보여 줘요.
              </T>
            </View>
          </>
        ) : (
          <EquipCards plan={plan} setCtl={(c) => set('ctl', c)} toggle={toggle} setHeat={(h) => set('heat', h)} setCurtain={(c) => set('curtain', c)} />
        )}
        {warns.map((w) => (
          <T key={w.text} size={11} color={w.color} style={{ lineHeight: 15 }}>{w.text}</T>
        ))}
      </View>
    </Screen>
  );
}
