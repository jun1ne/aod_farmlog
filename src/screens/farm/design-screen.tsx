/**
 * 1 새 스마트팜 설계 (담당: 최준원) — 화면 시안 "1 새 스마트팜 설계" 그대로
 * 고르는 대로 온실이 다시 솟아오르고 장비가 내려앉으며, 아래 패널의 처음 투자비·내 돈이 바로 바뀜.
 * 시안에 없던 "지역" 줄은 지역별 기상 데이터 결정(12-11)으로 맨 위에 더함 (지금은 파주만 고를 수 있음).
 */
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { allEquipment, CROP_ORDER, CROPS, DEFAULT_PLAN, investmentOf, man, type FarmPlan } from '@/sim/farm-plan';
import { REGIONS, regionOf } from '@/sim/regions';
import { useFarm } from '@/sim/store';

import { DesignArt } from './design-art';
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

const RENT_EXAMPLES = [
  { where: '전남 함평', what: '연 12만 원 · 3년 · 1인 450~500평(딸기)' },
  { where: '강원 삼척', what: '1년 단위 · 최대 6년 · 토마토·오이' },
  { where: '충북 영동', what: '3년 · 토마토·오이·가지 등 선택' },
];

const DOT: Record<string, string> = {
  '단순 제어기': '#9FD27E', '복합 제어기': '#9FD27E', '천창 개폐기': '#F2C94C', '보온커튼': '#ECDCB4', '히트펌프': '#AEBBC2',
  'CO2 발생기': '#C4CEC8', 'AL 스크린': '#7FA27A', '관수관비기': '#6EC1F0', '양액공급기': '#6E9CC0', '배지·베드': '#6E9CC0',
};
const target0 = (p: FarmPlan) => (p.mode === 'rent' ? 0 : investmentOf(p).total);
const dotOf = (name: string) => DOT[Object.keys(DOT).find((k) => name.startsWith(k)) ?? ''] ?? P.accent;

export default function DesignScreen() {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  useThemeMode();
  const f = useFarm();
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
      next.season = c.seasons[0].id;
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
    if (key === 'level') {
      setPlanState(next);
      return say(['기본 · 센서와 천창 자동', '+ 보온커튼 · 히트펌프 · 관수', '+ 복합 제어 · CO2 · 알루미늄 스크린'][val as number]);
    }
    if (key === 'season') {
      const sn = CROPS[plan.crop].seasons.find((x) => x.id === val);
      setPlanState(next);
      return say(`${sn?.name} 작형 · ${sn?.note}`);
    }
    if (key === 'region') { setPlanState(next); return say(`${regionOf(val as string).name} · 기상청 시간자료`); }
    setPlanState(next);
  };

  const rent = plan.mode === 'rent';
  const crop = CROPS[plan.crop];
  const inv = investmentOf(plan);
  const lv = rent ? 2 : plan.level;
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
    { label: '지역', opts: REGIONS.map((r) => opt(r.name.split(' ').at(-1) ?? r.name, r.ready ? '기상청 자료' : '준비 중', plan.region === r.id, () => (r.ready ? set('region', r.id) : say(`${r.name} 기상 자료는 준비 중이에요`)), !r.ready)) },
    { label: '방식', opts: [opt('직접 짓기', '내 땅에 새로', !rent, () => set('mode', 'build')), opt('임대형', '지자체 온실 빌리기', rent, () => set('mode', 'rent'))] },
    { label: '작물', opts: CROP_ORDER.map((id) => opt(CROPS[id].name.replace('방울토마토', '방울'), CROPS[id].logic ? '생육 계산' : '돈·난방', plan.crop === id, () => set('crop', id))) },
  ];
  if (!rent) {
    rows.push({ label: '면적', opts: [opt('1,000㎡', '약 300평', plan.area === 1000, () => set('area', 1000)), opt('3,300㎡', '약 1,000평', plan.area === 3300, () => set('area', 3300))] });
    rows.push({ label: '온실', opts: [opt('단동', '평당 약 31만', plan.structure === 'single', () => set('structure', 'single')), opt('연동', '평당 약 46만', plan.structure === 'multi', () => set('structure', 'multi'))] });
    rows.push({ label: '피복', opts: [opt('비닐', '아치형', !glass, () => set('cover', 'vinyl')), opt('유리', plan.structure === 'single' ? '연동만 가능' : '㎡당 30만', glass, () => (plan.structure === 'single' ? say('유리온실은 연동으로만 지어요') : set('cover', 'glass')), plan.structure === 'single')] });
  }
  rows.push({
    label: '재배',
    opts: crop.both
      ? [opt('토경', '흙에 심기', !hydro, () => set('method', 'soil')), opt('수경', '배지 + 양액', hydro, () => set('method', 'hydro'))]
      : [opt('구분 없음', '소득조사에 토경·수경 구분 없음', true, () => {})],
  });
  if (!rent) rows.push({ label: '장비', opts: [opt('기본', '센서·천창', lv === 0, () => set('level', 0)), opt('표준', '+보온·난방', lv === 1, () => set('level', 1)), opt('고급', '+CO2·스크린', lv === 2, () => set('level', 2))] });
  rows.push({ label: '작형', opts: crop.seasons.map((sn) => opt(sn.name, sn.note, plan.season === sn.id, () => set('season', sn.id))) });

  const warns: { text: string; color: string }[] = [
    { text: `${crop.name} · 밤 적온 ${crop.night} · 농가 평균 1년 소득 ${man(inv.income)}${rent ? ' (1,500㎡)' : ''}${crop.logic ? '' : ' · 생육 계산은 토마토만 있어 돈·난방만 계산'}`, color: P.sub },
  ];
  if (!rent && plan.structure === 'single') warns.push({ text: '단동 비규격 온실은 시설 현대화 지원에서 원칙적으로 빠져요 · 시·군이 작물 보고 판단', color: P.warn });
  else if (!rent && plan.area < 3000) warns.push({ text: '온실 신축 지원은 0.3ha(3,000㎡) 이상부터 · 지금은 온실을 내 돈으로 지어요', color: P.warn });
  else if (!rent) warns.push({ text: `온실 신축 지원 대상 · 사업단가(${glass ? '유리 ㎡당 30만' : '비닐 ㎡당 7.5만'})까지 50% 보조`, color: P.accent });
  if (hydro && !rent) warns.push({ text: '배지·베드 가격은 근거를 찾는 중이라 합계에서 빠져 있어요', color: P.mute });

  const legend = allEquipment(plan)
    .filter((it) => !(it.name === '복합 제어기' && lv < 2) && !(it.name === '단순 제어기' && lv === 2))
    .map((it) => ({ ...it, on: lv >= it.min && lv <= it.max }));

  const toastOp = toast ? (toastT < 0.22 ? toastT / 0.22 : toastT < 1.45 ? 1 : Math.max(0, 1 - (toastT - 1.45) / 0.35)) : 0;

  return (
    <Screen
      footer={
        <View style={{ flex: 1, gap: 8 }}>
          <View style={{ paddingVertical: 10, paddingHorizontal: 14, backgroundColor: P.surface, borderWidth: 1, borderColor: P.border, borderRadius: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <T size={11} color={P.mute}>{rent ? '처음 투자 (임대 · 약 1,500㎡)' : `초기 투자 (${plan.area.toLocaleString()}㎡)`}</T>
              <T size={22} w="bold">{rent ? '0원' : `${man(shown)} 원`}</T>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
              <T size={11} color={P.mute}>{rent ? `연 임대료 약 12만 원 · 1년 운영비 약 ${man(inv.opex)}` : `온실 ${man(inv.house)} + 장비 ${man(inv.equip)}`}</T>
              {!rent ? <T size={11} color={P.accent}>{`지원 받으면 내 돈 ${man(inv.own)}`}</T> : null}
            </View>
          </View>
          <Button
            label={crop.logic ? (rent ? '빌린 온실로 운영 시작  →' : '이 온실로 운영 시작  →') : '생육 계산은 토마토만 있어요'}
            disabled={!crop.logic}
            style={{ flex: 0, minHeight: 52 }}
            onPress={() => {
              f.startFarm(plan);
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
              <T size={12} w="bold" style={{ marginBottom: 6 }}>2026년 입주자 모집 예</T>
              {RENT_EXAMPLES.map((e) => (
                <View key={e.where} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, paddingVertical: 4, borderTopWidth: 1, borderTopColor: P.border }}>
                  <T size={11.5} w="bold">{e.where}</T>
                  <T size={11.5} color={P.sub} style={{ flex: 1, textAlign: 'right' }}>{e.what}</T>
                </View>
              ))}
              <T size={10.5} color={P.faint} style={{ marginTop: 6 }}>청년농 대상이 많고, 임대료·기간·작물은 지역마다 달라요. (보도)</T>
            </View>
          </>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 2 }}>
            {legend.map((it) => (
              <View key={it.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, borderWidth: 1, borderColor: it.on ? P.border2 : P.border }}>
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: it.on ? dotOf(it.name) : P.off }} />
                <T size={10.5} color={it.on ? P.text : P.faint}>
                  {it.name}
                  <T size={10.5} color={it.on ? P.accent : P.dim}>{` ${it.price == null ? '[확인 중]' : man(it.price)}`}</T>
                </T>
              </View>
            ))}
          </View>
        )}
        {warns.map((w) => (
          <T key={w.text} size={11} color={w.color} style={{ lineHeight: 15 }}>{w.text}</T>
        ))}
      </View>
    </Screen>
  );
}
