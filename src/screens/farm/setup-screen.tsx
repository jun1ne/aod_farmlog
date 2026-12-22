/**
 * 2 이번 주 설정값 (담당: 최준원) — 화면 시안 "2 이번 주 설정값" 그대로
 * 하루가 흐르는 온실(해·달·별, 천창·커튼·히트펌프·관수가 설정대로 움직임) + 센서 4칸 + 설정값 4줄 + 이번 주 요약.
 * 숫자는 이번 주 첫날의 내 온실 계산(simulateWeek)·농가 바깥 센서 기온·일사·온실 CO2 기록에서 가져옴.
 */
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { CROPS } from '@/sim/farm-plan';
import { addDays, controlsOf, CURTAIN_HUMID_UP, CURTAIN_OUT_BELOW, findIssue, heaterName, SETPOINT_OPTIONS, simulateWeek, type Setpoints } from '@/sim/greenhouse';
import { workText } from '@/sim/hand-work';
import { cropOf } from '@/sim/regions';
import { seasonData } from '@/sim/season';
import { useFarm } from '@/sim/store';

import { GreenhouseArt } from './greenhouse-art';
import { doorOf, frameBox, shapeOf } from './house-geo';
import { Button, P, Screen, T, useArtLayout, useThemeMode } from './ui';
import { HomeBtn } from './home-btn';
import { WeekBrief } from './week-brief';
import { ZoomArt } from './zoom-art';

const WEEK_WORD = ['첫째', '둘째', '셋째', '넷째', '다섯째'];
/** "2025-03-23" → "3월 넷째 주" */
function weekOfMonth(date: string) {
  const m = Number(date.slice(5, 7)), d = Number(date.slice(8, 10));
  return `${m}월 ${WEEK_WORD[Math.min(4, Math.floor((d - 1) / 7))]} 주`;
}

function Choice<V extends number | null>({ opts, value, onPick }: { opts: { v: V; label: string; off?: boolean }[]; value: V; onPick: (v: V) => void }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  return (
    <View style={{ flex: 1, flexDirection: 'row', gap: 4, backgroundColor: P.surface, borderRadius: 12, padding: 4 }}>
      {opts.map((o) => {
        const on = o.v === value;
        return (
          <Pressable
            key={String(o.v)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, disabled: !!o.off }}
            onPress={o.off ? undefined : () => onPick(o.v)}
            style={{ flex: 1, minHeight: 40, borderRadius: 9, backgroundColor: on ? P.accent : 'transparent', alignItems: 'center', justifyContent: 'center', opacity: o.off ? 0.35 : 1 }}>
            <T size={13} w="bold" color={on ? P.onAccent : P.sub}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** 설계에서 안 고른 장비의 설정 자리 (눌리지 않음) */
function NoEquip({ text }: { text: string }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  return (
    <View accessibilityState={{ disabled: true }} style={{ flex: 1, minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: P.border, backgroundColor: P.surface, opacity: 0.55 }}>
      <T size={12} color={P.sub}>{text}</T>
    </View>
  );
}

function SetRow({ label, children }: { label: string; children: React.ReactNode }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 70 }}>
        <T size={12} color={P.sub} style={{ lineHeight: 16 }}>{label}</T>
      </View>
      {children}
    </View>
  );
}

export default function SetupScreen() {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  useThemeMode();
  const f = useFarm();
  const { artW, artH, wide } = useArtLayout(240 / 390);
  const data = useMemo(() => seasonData(f.plan), [f.plan]);
  const [hour, setHour] = useState(19);
  const [running, setRunning] = useState(true);
  const [skipped, setSkipped] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setHour((h) => (h + 0.12) % 24), 120);
    return () => clearInterval(id);
  }, [running]);

  if (!f.started) {
    return (
      <Screen footer={<Button label="설계하러 가기" onPress={() => router.replace('/farm-design')} />}>
        <View style={{ padding: 20 }}><T size={21} w="bold">아직 설계한 스마트팜이 없어요</T></View>
      </Screen>
    );
  }
  if (f.finished) {
    return (
      <Screen footer={<Button label="창업 판단 리포트 보기" onPress={() => router.replace('/report')} />}>
        <View style={{ padding: 20 }}><T size={21} w="bold">이번 작기가 끝났어요</T></View>
      </Screen>
    );
  }

  const plan = f.plan;
  const week = data.weeks[f.weekIndex];
  const sp = f.setpoints;
  const ctl = controlsOf(plan);
  const my = simulateWeek(week, f.weekIndex, plan, sp, data.weather);
  const update = (patch: Partial<Setpoints>) => f.setSetpoints({ ...sp, ...patch });
  // 이번 주 일사가 기상청 관측으로 채운 구간인지 (농가 일사 센서가 안 맞는 기간)
  const wkEnd = addDays(week.startDate, 6);
  const solarAsos = data.farm.estimated.some((e) => e.field === 'outside.solar' && e.from.slice(0, 10) <= wkEnd && e.to.slice(0, 10) >= week.startDate);

  // 지금 시각 (첫날)
  const night = hour < 6 || hour >= 18;
  const slot = Math.floor(hour * 2);
  const h = Math.floor(hour);
  const inT = my.temp[slot] ?? 0;
  const hum = Math.round(my.humidity[slot] ?? 0);
  const out = my.outside[h] ?? 0;
  const solarW = Math.round(((my.solar[h] ?? 0) * 1e6) / 3600);
  const co2 = week.co2[slot];
  const raw = week.temp[slot] ?? 0;
  const ventOpen = my.vent[slot] ?? 0;
  const heatOn = ctl.heater && sp.heatNight !== null && raw < sp.heatNight;
  const curtainOn = night && ctl.curtain && sp.curtainAuto && out < CURTAIN_OUT_BELOW;
  const watering = hour >= 8 && hour < 16;
  const acts: { text: string; bg: string }[] = [];
  if (ventOpen) acts.push({ text: `천창 ${Math.round(ventOpen * 100)}% 열림`, bg: P.warnFill });
  if (curtainOn) acts.push({ text: '보온커튼 닫힘', bg: '#ECDCB4' });
  if (heatOn) acts.push({ text: `${heaterName(plan)} 가동 · 목표 ${sp.heatNight}℃`, bg: P.heatFill });
  if (watering) acts.push({ text: ctl.irr ? `관수 중 · ${['적게', '보통', '많이'][sp.waterPerDay]}` : '손으로 물 주는 중', bg: '#6EC1F0' });

  const tState = inT < 10 ? ['저온', P.bad] : inT < 13 ? ['조금 낮음', P.warn] : inT > 28 ? ['고온', P.bad] : ['적정', P.accent];
  const hState = hum >= 90 ? ['높음 · 병 주의', P.bad] : hum >= 84 ? ['조금 높음', P.warn] : ['적정', P.accent];

  // 요약은 지난주 결과로 (12-22 피드백: 이번 주 예보를 보여 주면 위기가 미리 드러남 → 위기는 재생 중 돌발로만)
  const last = f.results.at(-1);
  const grow = !last
    ? ['막 심었어요', P.accent]
    : last.coldHours > 0 ? [`밤 저온 ${last.coldHours}시간 · 착과 나빠짐`, P.bad]
      : last.hotHours > 0 ? [`낮 고온 ${last.hotHours}시간`, P.warn]
        : ['잘 자라는 중', P.accent];
  const top = last?.risks[0];
  const risk = !top ? ['아직 없음', P.accent] : [`${top.name} ${top.value} · ${top.value >= 70 ? '위험' : top.value >= 40 ? '주의' : '안전'}`, top.value >= 70 ? P.bad : top.value >= 40 ? P.warn : P.accent];

  const rent = plan.mode === 'rent';
  const shape = shapeOf(plan);
  const door = doorOf(shape, frameBox(artW, artH));
  const bays = shape.bays;
  const season = cropOf(plan.region, plan.season).label;
  const sub = rent ? `임대형 연동 · ${season}` : `${plan.structure === 'multi' ? '연동' : '단동'} ${bays}동 · ${plan.ctl === 'complex' ? '복합' : '단순'} 제어 · ${season}`;
  // 위기 없는 주는 지금 설정값 그대로 건너뛸 수 있음 (1년 작기 40~50주, 12-15 결정: 주 단위 + 건너뛰기)
  // 12-22: 위기가 있는 주인지 미리 알려 주지 않음 → 건너뛰다 위기 주를 만나면 재생으로 넘어가 돌발로 보여 줌
  const crisisNow = !!findIssue(my);
  const mm = Math.floor((hour - h) * 6) * 10;
  const phase = hour < 5 ? '밤' : hour < 7 ? '새벽' : hour < 17 ? '낮' : hour < 19 ? '해 질 녘' : '밤';

  const fixed = (
    <View>
        <View style={{ paddingTop: 12, paddingHorizontal: 16, paddingBottom: 8, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 8 }}>
          <View style={{ flexGrow: 1, flexShrink: 1, minWidth: 180, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <HomeBtn />
            <View style={{ flexShrink: 1 }}>
            <T size={11} w="medium" color={P.mute} style={{ letterSpacing: 1 }}>{`STEP 2 / 4 · ${sub}`}</T>
            <T size={21} w="bold">
              {`${week.week}주차 `}
              <T size={13} w="medium" color={P.mute}>{`/ ${f.totalWeeks}주 · ${weekOfMonth(week.startDate)}`}</T>
            </T>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={running ? '시간 멈추기' : '시간 흐르기'}
            onPress={() => setRunning(!running)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: P.border2, backgroundColor: P.surface }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: night ? P.cool : P.warnFill }} />
            <T size={12}>{`${phase} ${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}${running ? '' : ' · 멈춤'}`}</T>
          </Pressable>
          <View style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: P.border2, backgroundColor: P.surface, justifyContent: 'center' }}>
            <T size={12} color={P.sub}>{`바깥 ${out.toFixed(1)}℃ · ${night ? '밤' : solarW >= 300 ? '맑음' : '흐림'}${data.estimated[f.weekIndex]?.[h] ? ' · 추정' : ''}`}</T>
          </View>
          </View>
        </View>

        <View style={{ width: artW, alignSelf: 'center' }}>
          <ZoomArt
            width={artW}
            height={artH}
            rounded={wide}
            door={door}
            onEnter={Platform.OS === 'web' ? () => router.push('/inside') : undefined}
            render={(vb, zoom, cam) => (
              <GreenhouseArt
                width={artW}
                height={artH}
                shape={shape}
                vb={vb}
                zoom={zoom}
                cam={cam}
                state={{ heater: ctl.heater, hasCurtain: ctl.curtain, fan: plan.mode === 'rent' || plan.equip.fan, co2: plan.mode === 'rent' || plan.equip.co2, shade: !!my.shade?.[slot], hour, heatOn, vent: ventOpen, watering, curtain: curtainOn, prog: Math.min(1, 0.3 + (0.7 * f.weekIndex) / 8), trusses: f.results.at(-1)?.trusses ?? [], humid: night && hum >= 84 }}
              />
            )}>
          <View pointerEvents="none" style={{ position: 'absolute', left: 12, top: 10, gap: 4 }}>
            {acts.map((a) => (
              <View key={a.text} style={{ backgroundColor: a.bg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, alignSelf: 'flex-start' }}>
                <T size={11} w="bold" color={P.ink}>{a.text}</T>
              </View>
            ))}
          </View>
          </ZoomArt>
        </View>
    </View>
  );

  return (
    <Screen
      fixed={fixed}
      footer={
        <>
          <Button
            kind="ghost"
            label="조용한 주 건너뛰기"
            onPress={() => {
              if (crisisNow) return router.push('/replay');
              const n = f.skipQuiet();
              setSkipped(n);
              if (f.weekIndex + n >= f.totalWeeks) router.replace('/report');
            }}
            style={{ minHeight: 52 }}
          />
          <Button label="1주 진행 · 실측으로 재생" onPress={() => router.push('/replay')} style={{ minHeight: 52, flex: 1.6 }} />
        </>
      }>
      <View style={{ paddingTop: 10, paddingHorizontal: 16, flexDirection: 'row', gap: 6 }}>
        {[
          { name: '실내 온도', value: `${inT.toFixed(1)}℃`, state: tState[0], color: tState[1] },
          { name: '습도', value: `${hum}%`, state: hState[0], color: hState[1] },
          { name: 'CO2', value: co2 == null ? '–' : String(Math.round(co2)), state: night ? '밤엔 쌓임' : '광합성 중', color: P.accent },
          { name: '일사', value: String(solarW), state: 'W/㎡', color: P.mute },
        ].map((x) => (
          <View key={x.name} style={{ flex: 1, backgroundColor: P.surface, borderWidth: 1, borderColor: P.border, borderRadius: 12, paddingVertical: 7, paddingHorizontal: 9 }}>
            <T size={10} color={P.mute}>{x.name}</T>
            <T size={16} w="bold">{x.value}</T>
            <T size={10} color={x.color}>{x.state}</T>
          </View>
        ))}
      </View>

      <View style={{ paddingTop: 12, paddingHorizontal: 20, gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          {skipped > 0 ? (
            <T size={12} color={P.accent} style={{ marginBottom: 6 }}>{`조용한 ${skipped}주를 지금 설정값으로 지나왔어요`}</T>
          ) : null}
          <T size={13} w="bold">이번 주 설정값</T>
          <T size={11} color={P.mute}>설정하면 장비가 알아서 움직여요</T>
        </View>
        <SetRow label={'밤 난방\n목표 온도'}>
          {ctl.heater ? (
            <Choice value={sp.heatNight} onPick={(v) => update({ heatNight: v })} opts={SETPOINT_OPTIONS.heatNight.map((v) => ({ v, label: v === null ? '끔' : `${v}℃` }))} />
          ) : (
            <NoEquip text="난방기 없음 · 설계에서 안 고른 장비예요" />
          )}
        </SetRow>
        <SetRow label={'천창\n여는 온도'}>
          {ctl.vent ? (
            <Choice value={sp.ventDay} onPick={(v) => update({ ventDay: v })} opts={SETPOINT_OPTIONS.ventDay.map((v) => ({ v, label: `${v}℃` }))} />
          ) : (
            <NoEquip text="천창 개폐기 없음 · 설계에서 안 고른 장비예요" />
          )}
        </SetRow>
        <SetRow label="관수량">
          {ctl.irr ? (
            <Choice value={sp.waterPerDay} onPick={(v) => update({ waterPerDay: v })} opts={SETPOINT_OPTIONS.waterPerDay.map((v) => ({ v, label: ['적게', '보통', '많이'][v] }))} />
          ) : (
            <NoEquip text="관수 장비 없음 · 손으로 보통만큼 줘요" />
          )}
        </SetRow>
        <SetRow label={'차광 스크린\n치는 온도'}>
          {ctl.shade ? (
            <Choice value={sp.shadeAbove} onPick={(v) => update({ shadeAbove: v })} opts={SETPOINT_OPTIONS.shadeAbove.map((v) => ({ v, label: v === null ? '끔' : `${v}℃` }))} />
          ) : (
            <NoEquip text="차광 스크린 없음 · 설계에서 안 고른 장비예요" />
          )}
        </SetRow>
        <SetRow label={'곁순 따기\n(손일)'}>
          <Choice value={sp.pruneEvery} onPick={(v) => update({ pruneEvery: v })} opts={SETPOINT_OPTIONS.pruneEvery.map((v) => ({ v, label: ['안 함', '매주', '2주마다'][v] }))} />
        </SetRow>
        <T size={10.5} color={f.work.shoot + f.work.leaf > 0 ? P.accent : P.faint} style={{ marginTop: -4, marginLeft: 80, lineHeight: 14 }}>
          {f.work.shoot + f.work.leaf > 0 ? '이번 주는 온실에서 직접 땄어요 · 딴 것으로 쳐요' : '안 따면 곁순이 영양을 나눠 가져 활력 ↓ · 따면 손으로 옮는 병 위험 ↑'}
        </T>
        <SetRow label={'보온커튼\n밤 자동'}>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: sp.curtainAuto, disabled: !ctl.curtain }}
            onPress={ctl.curtain ? () => update({ curtainAuto: !sp.curtainAuto }) : undefined}
            style={{ flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: P.border, backgroundColor: P.surface, opacity: ctl.curtain ? 1 : 0.4 }}>
            <T size={12} color={P.sub} style={{ flex: 1, lineHeight: 16 }}>{ctl.curtain ? `바깥이 ${CURTAIN_OUT_BELOW}℃ 아래면 닫힘\n난방비 ↓ · 밤 습도 +${CURTAIN_HUMID_UP}%p(병 위험 ↑)` : '보온커튼 없음 · 설계에서 안 고른 장비예요'}</T>
            <View style={{ width: 44, height: 24, borderRadius: 999, backgroundColor: sp.curtainAuto && ctl.curtain ? P.accent : P.off }}>
              <View style={{ position: 'absolute', top: 3, left: sp.curtainAuto && ctl.curtain ? 23 : 3, width: 18, height: 18, borderRadius: 9, backgroundColor: P.surface }} />
            </View>
          </Pressable>
        </SetRow>
        <View style={{ backgroundColor: P.surface, borderWidth: 1, borderColor: P.border, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T size={13} color={P.sub}>{`${CROPS[plan.crop].name} (지난주)`}</T>
            <T size={13} w="bold" color={grow[1]}>{grow[0]}</T>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T size={13} color={P.sub}>병해충 (지난주)</T>
            <T size={13} w="bold" color={risk[1]}>{risk[0]}</T>
          </View>
          {workText(f.work) ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <T size={13} color={P.sub}>온실에서 직접 한 일</T>
              <T size={13} w="bold" color={P.accent} style={{ flex: 1, textAlign: 'right' }}>{workText(f.work)}</T>
            </View>
          ) : null}
          <T size={10} color={P.faint} style={{ lineHeight: 14 }}>
            {`난방비 계산 · 난방부하계수(피복·보온커튼별, 농사로 피복자재 열절감 표) × 피복 면적 × 안팎 온도차, 밤 난방 없는 온도 = min(농가 기록, 바깥 + 1℃), ${ctl.heaterKind === 'oil' ? '등유 8,740kcal/L(에너지열량 환산기준)·면세 실내등유 1,143원/L(오피넷 2025 경기) · 온풍기 효율 85%는 게임 설정값' : '농사용 전기 65.9원/kWh · 히트펌프 효율 3배는 게임 설정값'}`}
          </T>
        </View>
        <WeekBrief week={week} weekIndex={f.weekIndex} plan={plan} sp={sp} weather={data.weather} my={my} solarAsos={solarAsos} />
      </View>
    </Screen>
  );
}
