/** 2 이번 주 설정 (담당: 최준원) — 제어기에 넣을 설정값을 정하면 온실이 그대로 움직임 */
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { addDays, controlsOf, md, SETPOINT_OPTIONS, simulateWeek, sumHeat, type Setpoints } from '@/sim/greenhouse';
import { won } from '@/sim/farm-plan';
import { regionOf } from '@/sim/regions';
import { seasonData } from '@/sim/season';
import { useFarm } from '@/sim/store';

import { GreenhouseArt } from './greenhouse-art';
import { Badge, Button, Card, Header, P, Row, Screen, SectionTitle, Segment, T, Tile } from './ui';

export default function SetupScreen() {
  const f = useFarm();
  const data = useMemo(() => seasonData(f.plan), [f.plan]);
  const [hour, setHour] = useState(19);
  const [running, setRunning] = useState(true);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setHour((h) => (h + 0.12) % 24), 120);
    return () => clearInterval(id);
  }, [running]);

  if (!f.started) {
    return (
      <Screen footer={<Button label="설계하러 가기" onPress={() => router.replace('/farm-design')} />}>
        <Header step="STEP 2 / 4" title="아직 설계한 스마트팜이 없어요" />
      </Screen>
    );
  }
  if (f.finished) {
    return (
      <Screen footer={<Button label="창업 판단 리포트 보기" onPress={() => router.replace('/report')} />}>
        <Header step="STEP 2 / 4" title="이번 작기가 끝났어요" sub={`${f.totalWeeks}주 운영을 마쳤어요`} />
      </Screen>
    );
  }

  const week = data.weeks[f.weekIndex];
  const sp = f.setpoints;
  const ctl = controlsOf(f.plan);
  const my = simulateWeek(week, f.weekIndex, f.plan, sp, data.weather);
  const heat = sumHeat(my);
  const last = f.results.at(-1);
  const night = hour < 6 || hour >= 18;
  const slot = Math.floor(hour * 2);
  // 첫째 날의 같은 시각 값을 보여 줌
  const inT = my.temp[slot] ?? 0;
  const out = my.outside[Math.floor(hour)] ?? 0;
  const hum = my.humidity[slot] ?? 0;
  const vent = !night && inT >= sp.ventDay - 1 ? 0.7 : 0;
  const heatOn = ctl.heater && sp.heatNight !== null && (week.temp[slot] ?? 99) < sp.heatNight;
  const water = sp.waterPerDay > 0 && hour >= 8 && hour < 8 + 4 * sp.waterPerDay;
  const curtain = night && ctl.curtain && sp.curtainAuto;
  const update = (patch: Partial<Setpoints>) => f.setSetpoints({ ...sp, ...patch });
  const nightMin = Math.min(...my.outside.filter((_, i) => i % 24 < 7));
  const outbreak = last?.outbreaks.length ? last.outbreaks[0] : null;

  return (
    <Screen
      footer={
        <>
          <Button kind="ghost" label="처음" onPress={() => router.replace('/')} style={{ flex: 0.6 }} />
          <Button label="1주 진행 · 실측으로 재생" onPress={() => router.push('/replay')} style={{ flex: 1.6 }} />
        </>
      }>
      <Header
        step={`STEP 2 / 4 · ${regionOf(f.plan.region).name}`}
        title={`${week.week}주차 설정`}
        sub={`${md(week.startDate)}~${md(addDays(week.startDate, 6))} · ${last?.stage ?? '정식·뿌리 내리기'}`}
        right={
          <Pressable onPress={() => setRunning(!running)} style={{ padding: 6 }}>
            <T size={12} color={night ? P.cool : P.warn} w="bold">{`${night ? '밤' : '낮'} ${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor((hour % 1) * 6) * 10).padStart(2, '0')}`}</T>
            <T size={10} color={P.mute}>{running ? '시간 멈추기' : '시간 흐르기'}</T>
          </Pressable>
        }
      />
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <GreenhouseArt
          height={220}
          state={{ hour, heatOn, vent, watering: water, curtain, prog: Math.min(1, 0.3 + (0.7 * f.weekIndex) / 8), trusses: last?.trusses ?? [], bugs: !!outbreak, humid: hum >= 90 }}
        />
        <View style={{ position: 'absolute', left: 10, top: 10, gap: 4 }}>
          {vent ? <Badge bg={P.warn}>천창 열림</Badge> : null}
          {curtain ? <Badge bg="#ECDCB4">보온커튼 닫힘</Badge> : null}
          {heatOn ? <Badge bg={P.heat}>{`히트펌프 · 목표 ${sp.heatNight}℃`}</Badge> : null}
          {water ? <Badge bg="#6EC1F0">관수 중</Badge> : null}
          {outbreak ? <Badge bg={P.bad}>{`${outbreak} 발생`}</Badge> : null}
        </View>
      </Card>
      <View style={{ flexDirection: 'row', gap: 6, marginHorizontal: 16, marginTop: 8 }}>
        <Tile name="실내" value={`${inT.toFixed(1)}℃`} state={inT < 10 ? '저온' : inT > 28 ? '고온' : '적정'} color={inT < 10 ? P.bad : inT > 28 ? P.bad : P.accent} />
        <Tile name="바깥" value={`${out.toFixed(1)}℃`} state="기상청 관측" />
        <Tile name="습도" value={`${Math.round(hum)}%`} state={hum >= 90 ? '병 주의' : '적정'} color={hum >= 90 ? P.warn : P.accent} />
      </View>

      <Card>
        <SectionTitle right={<T size={11} color={P.mute}>제어기가 알아서 움직여요</T>}>이번 주 설정값</SectionTitle>
        <Row label="난방 온도">
          <Segment
            value={sp.heatNight}
            onChange={(v) => update({ heatNight: v })}
            options={SETPOINT_OPTIONS.heatNight.map((v) => ({ value: v, label: v === null ? '끔' : `${v}℃`, disabled: !ctl.heater && v !== null }))}
          />
        </Row>
        <Row label="낮 환기">
          <Segment value={sp.ventDay} onChange={(v) => update({ ventDay: v })} options={SETPOINT_OPTIONS.ventDay.map((v) => ({ value: v, label: `${v}℃ 넘으면` }))} />
        </Row>
        <Row label="관수">
          <Segment value={sp.waterPerDay} onChange={(v) => update({ waterPerDay: v })} options={SETPOINT_OPTIONS.waterPerDay.map((v) => ({ value: v, label: v === 0 ? '안 줌' : `하루 ${v}번` }))} />
        </Row>
        <Row label="보온커튼">
          <Segment
            value={sp.curtainAuto ? 1 : 0}
            onChange={(v) => update({ curtainAuto: v === 1 })}
            options={[{ value: 1, label: '밤에 자동 닫기', disabled: !ctl.curtain }, { value: 0, label: '안 씀' }]}
          />
        </Row>
        {!ctl.heater ? <T size={11} color={P.warn}>기본 장비에는 히트펌프·보온커튼이 없어 난방할 수 없어요.</T> : null}
        <T size={11} color={P.dim}>토마토 권장: 낮 25~28℃, 밤 13~15℃, 환기 27℃ (농업기술길잡이 토마토)</T>
      </Card>

      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View>
            <T size={11} color={P.mute}>이번 주 예상 난방비</T>
            <T size={18} w="bold">{won(heat)}</T>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <T size={11} color={P.mute}>이번 주 가장 추운 새벽</T>
            <T size={18} w="bold" color={nightMin < 0 ? P.cool : P.text}>{`${nightMin.toFixed(1)}℃`}</T>
          </View>
        </View>
        {f.pestPlan ? <T size={12} color={P.accent} style={{ marginTop: 6 }}>{`이번 주 ${f.pestPlan === 'pestControl' ? '해충 방제(살충제)' : '병 방제(살균제)'}를 해요 · 3만 9,500원`}</T> : null}
        {last?.pestText ? <T size={11.5} color={P.sub} style={{ marginTop: 6 }}>{last.pestText}</T> : null}
      </Card>
    </Screen>
  );
}
