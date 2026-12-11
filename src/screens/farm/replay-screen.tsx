/**
 * 3 1주 실측 재생 (담당: 최준원)
 * 한 주를 1시간씩 재생. 온실과 "내 토마토"가 함께 움직이고, 이슈가 생기면 멈춰서 대응을 고름.
 * 주가 끝나면 엔진으로 생육·병해충을 계산해 이번 주 정리를 보여 주고, 병해충이 발생했으면 방제를 고름.
 */
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { FontFamily } from '@/constants/theme';
import { getChoices, type EventChoice, type WeekEvent } from '@/engine';
import { won } from '@/sim/farm-plan';
import { addDays, controlsOf, findIssue, md, simulateWeek, sumHeat } from '@/sim/greenhouse';
import { seasonData, trussViews, type PestPlan, type WeekResult } from '@/sim/season';
import { useFarm } from '@/sim/store';

import { GreenhouseArt } from './greenhouse-art';
import { PlantSvg } from './plant-card';
import { Badge, Button, Card, Header, P, RiskBar, Screen, SectionTitle, T, Tile } from './ui';

const DAYS = ['일', '월', '화', '수', '목', '금', '토'];

export default function ReplayScreen() {
  const f = useFarm();
  const data = useMemo(() => seasonData(f.plan), [f.plan]);
  // 주를 마치면 store의 weekIndex가 다음 주로 넘어가므로, 이 화면은 처음 연 주를 계속 씀
  const [idx] = useState(f.weekIndex);
  const week = data.weeks[idx];
  const [h, setH] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [choice, setChoice] = useState<EventChoice>();
  const [result, setResult] = useState<WeekResult>();
  const [pestPick, setPestPick] = useState<PestPlan | 'watch' | undefined>();
  const doneRef = useRef(false);

  const base = useMemo(() => (week ? simulateWeek(week, idx, f.plan, f.setpoints, data.weather) : null), [week, idx, f.plan, f.setpoints, data.weather]);
  const issue = useMemo(() => (base ? findIssue(base) : null), [base]);
  const my = useMemo(
    () => (week && base ? (choice && issue ? simulateWeek(week, idx, f.plan, f.setpoints, data.weather, { choice, fromSlot: issue.slot }) : base) : null),
    [week, base, choice, issue, idx, f.plan, f.setpoints, data.weather],
  );
  const paused = !!issue && !choice && h * 2 >= issue.slot;

  useEffect(() => {
    if (!playing || paused || result) return;
    const id = setInterval(() => setH((x) => Math.min(167, x + 1)), 240 / speed);
    return () => clearInterval(id);
  }, [playing, paused, speed, result]);

  useEffect(() => {
    if (h < 167 || doneRef.current || !my) return;
    doneRef.current = true;
    const r = f.finishWeek(my, choice && issue ? { choice, title: issue.title } : undefined);
    setResult(r);
  }, [h, my, choice, issue, f]);

  if (!week || !my || !base) {
    return (
      <Screen footer={<Button label="처음으로" onPress={() => router.replace('/')} />}>
        <Header step="STEP 3 / 4" title="진행할 주가 없어요" />
      </Screen>
    );
  }

  const slot = h * 2;
  const day = Math.floor(h / 24), hr = h % 24;
  const night = hr >= 18 || hr < 7;
  const date = addDays(week.startDate, day);
  const ctl = controlsOf(f.plan);
  const sp = f.setpoints;
  const mineNow = my.temp[slot] ?? 0;
  const outNow = my.outside[h] ?? 0;
  const humNow = my.humidity[slot] ?? 0;
  const heatOn = ctl.heater && sp.heatNight !== null && (week.temp[slot] ?? 99) < sp.heatNight;
  const vent = !night && (week.temp[slot] ?? 0) > sp.ventDay ? 0.8 : 0;
  const cost = sumHeat(my, slot) + (choice?.cost ?? 0);
  const trussesNow = trussViews(f.core.growth, date);
  const prog = Math.min(1, 0.3 + (0.7 * (idx + h / 168)) / 8);
  const bugs = (f.results.at(-1)?.outbreaks.length ?? 0) > 0 && f.pestPlan === null;

  // 온실 기록
  const log: { t: string; text: string; c: string }[] = [];
  const stamp = (i: number) => `${md(addDays(week.startDate, Math.floor(i / 24)))}(${DAYS[new Date(addDays(week.startDate, Math.floor(i / 24)) + 'T00:00:00Z').getUTCDay()]}) ${String(i % 24).padStart(2, '0')}시`;
  for (let i = 0; i <= h; i++) {
    const s = i * 2;
    if (i % 24 === 18 && ctl.curtain && sp.curtainAuto) log.push({ t: stamp(i), text: '보온커튼 자동으로 닫힘', c: '#ECDCB4' });
    const heatingNow = ctl.heater && sp.heatNight !== null && (week.temp[s] ?? 99) < sp.heatNight;
    const heatingBefore = i > 0 && ctl.heater && sp.heatNight !== null && (week.temp[s - 2] ?? 99) < sp.heatNight;
    if (heatingNow && !heatingBefore) log.push({ t: stamp(i), text: `히트펌프 가동 · 목표 ${sp.heatNight}℃ (실측 ${(week.temp[s] ?? 0).toFixed(1)}℃)`, c: P.heat });
    trussesNow.forEach((t) => { if (t.flowerDate === addDays(week.startDate, Math.floor(i / 24)) && i % 24 === 9) log.push({ t: stamp(i), text: `${t.no}화방 꽃이 피기 시작했어요`, c: P.warn }); });
    if (issue && s === issue.slot - (issue.slot % 2)) log.push({ t: stamp(i), text: `${issue.title} · ${choice ? choice.label : '대응을 골라 주세요'}`, c: P.bad });
  }

  const weekChoices = issue ? getChoices({ kind: issue.kind } as WeekEvent) : [];
  const outbreak = result && result.outbreaks.length ? result.outbreaks[0] : null;
  const needPest = !!outbreak && pestPick === undefined;
  const pestRisk = result?.risks.find((r) => r.name === outbreak);
  const lastWeek = f.weekIndex >= f.totalWeeks;

  return (
    <Screen
      footer={
        result ? (
          <>
            <Button kind="ghost" label="리포트" onPress={() => router.replace('/report')} style={{ flex: 0.8 }} />
            <Button
              label={needPest ? '대응을 먼저 골라 주세요' : lastWeek ? '작기 끝 · 리포트 보기' : '다음 주 설정'}
              disabled={needPest}
              style={{ flex: 1.4 }}
              onPress={() => {
                f.setPestPlan(pestPick && pestPick !== 'watch' ? pestPick : null);
                router.replace(lastWeek ? '/report' : '/setup');
              }}
            />
          </>
        ) : (
          <>
            <Button label={paused ? '대응을 골라 주세요' : playing ? '일시 정지' : '계속 재생'} disabled={paused} onPress={() => setPlaying(!playing)} style={{ flex: 1.5 }} />
            <Button kind="ghost" label={speed === 1 ? '1배' : '4배'} onPress={() => setSpeed(speed === 1 ? 4 : 1)} style={{ flex: 0.5 }} />
            <Button kind="ghost" label="끝까지" onPress={() => { if (paused) return; setH(issue && !choice ? Math.max(h, Math.floor(issue.slot / 2)) : 167); }} style={{ flex: 0.6 }} />
          </>
        )
      }>
      <Header
        step={`STEP 3 / 4 · 실측 재생`}
        title={`${week.week}주차`}
        sub={`${md(week.startDate)}~${md(addDays(week.startDate, 6))} · 기준 기록은 임시 샘플`}
        right={
          <View style={{ alignItems: 'flex-end' }}>
            <T size={17} w="bold" color={night ? P.cool : P.warn}>{`${DAYS[new Date(date + 'T00:00:00Z').getUTCDay()]} ${String(hr).padStart(2, '0')}:00`}</T>
            <T size={10.5} color={P.mute}>{result ? '이번 주 끝' : paused ? '이슈 발생 · 멈춤' : playing ? '재생 중' : '일시 정지'}</T>
          </View>
        }
      />
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <View style={{ width: '100%' }}>
          <GreenhouseArt
            height={190}
            k={40}
            shift={-62}
            state={{ hour: hr + 0.5, heatOn, vent, watering: sp.waterPerDay > 0 && hr >= 8 && hr < 8 + 4 * sp.waterPerDay, curtain: night && ctl.curtain && sp.curtainAuto, prog, trusses: trussesNow, bugs, humid: humNow >= 90 }}
          />
        </View>
        <View style={{ position: 'absolute', right: 8, top: 8, bottom: 8, width: 124, backgroundColor: 'rgba(14,23,17,0.82)', borderWidth: 1, borderColor: P.border2, borderRadius: 12, padding: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T size={10.5} w="bold">내 토마토</T>
            <T size={9.5} color={P.mute}>{`활력 ${Math.round(f.core.growth.vitality)}`}</T>
          </View>
          <PlantSvg trusses={trussesNow} prog={prog} bugs={bugs} width={110} height={118} />
          <T size={9.5} color={P.sub} numberOfLines={2}>{trussesNow.filter((t) => t.state !== '아직').map((t) => `${t.no}화방 ${t.state}`).slice(-2).join(' · ') || '뿌리 내리는 중'}</T>
        </View>
      </Card>
      <View style={{ flexDirection: 'row', gap: 6, marginHorizontal: 16, marginTop: 8 }}>
        <Tile name="내 온실" value={`${mineNow.toFixed(1)}℃`} state={mineNow < 10 ? '생육 멈춤' : mineNow < 13 ? '조금 낮음' : mineNow > 28 ? '고온' : '적정'} color={mineNow < 10 ? P.bad : mineNow < 13 ? P.warn : mineNow > 28 ? P.bad : P.accent} />
        <Tile name="바깥" value={`${outNow.toFixed(1)}℃`} state={data.weather.region.name} />
        <Tile name="습도" value={`${Math.round(humNow)}%`} state={humNow >= 90 ? '병 주의' : '적정'} color={humNow >= 90 ? P.warn : P.accent} />
        <Tile name="이번 주 비용" value={won(cost)} state="난방+대응" />
      </View>

      <Card>
        <TempChart my={my.temp} record={week.temp} outside={my.outside} upto={h} startDate={week.startDate} />
      </Card>

      {paused && issue ? (
        <Card tone="bad">
          <SectionTitle right={<Badge bg={P.bad}>멈춤</Badge>}>{issue.title}</SectionTitle>
          <T size={12} color={P.sub}>{issue.detail}</T>
          <View style={{ gap: 6, marginTop: 8 }}>
            {weekChoices.map((c) => (
              <Pressable key={c.id} onPress={() => { setChoice(c); setPlaying(true); }} style={{ borderWidth: 1, borderColor: P.border2, borderRadius: 10, padding: 10, flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <T size={13} w="bold">{c.label}</T>
                  <T size={11} color={P.mute}>{c.summary}</T>
                </View>
                <T size={12} w="bold">{c.cost ? `+${won(c.cost)}` : '0원'}</T>
              </Pressable>
            ))}
          </View>
        </Card>
      ) : null}

      {!result ? (
        <Card>
          <SectionTitle>온실 기록</SectionTitle>
          {(log.length ? log.slice(-6).reverse() : [{ t: stamp(0), text: '이번 주 재생 시작', c: P.sub }]).map((e, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 8, marginBottom: 3 }}>
              <T size={11} color={P.mute} style={{ width: 82 }}>{e.t}</T>
              <T size={11.5} color={e.c} style={{ flex: 1 }}>{e.text}</T>
            </View>
          ))}
        </Card>
      ) : (
        <WeekSummary result={result} choice={choice} outbreak={outbreak} pestRisk={pestRisk?.value} pestPick={pestPick} setPestPick={setPestPick} />
      )}
    </Screen>
  );
}

function WeekSummary({ result, choice, outbreak, pestRisk, pestPick, setPestPick }: {
  result: WeekResult; choice?: EventChoice; outbreak: string | null; pestRisk?: number;
  pestPick: PestPlan | 'watch' | undefined; setPestPick: (p: PestPlan | 'watch') => void;
}) {
  const isPest = result.risks.find((r) => r.name === outbreak)?.pest ?? true;
  return (
    <>
      <Card>
        <SectionTitle right={<Badge>{result.stage}</Badge>}>이번 주 정리</SectionTitle>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Tile name="난방비" value={won(result.heatWon)} />
          <Tile name="내 온실 최저" value={`${result.minTemp.toFixed(1)}℃`} color={result.minTemp < 10 ? P.bad : P.accent} />
          <Tile name="생육 멈춘 시간" value={`${result.coldHours}시간`} color={result.coldHours ? P.bad : P.accent} />
        </View>
        {choice ? <T size={12} color={P.sub} style={{ marginTop: 8 }}>{choice.result}</T> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 8 }}>
          {[...result.milestones, ...result.changes].map((c) => (
            <View key={c} style={{ backgroundColor: c.includes('+') ? '#3A1F18' : '#1E2B21', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
              <T size={11} color={c.includes('+') ? P.bad : P.accent}>{c}</T>
            </View>
          ))}
          {!result.milestones.length && !result.changes.length ? <T size={11.5} color={P.mute}>이번 주는 큰 변화 없이 자랐어요.</T> : null}
        </View>
      </Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginHorizontal: 16, marginTop: 8 }}>
        {result.trusses.map((t) => (
          <View key={t.no} style={{ flexBasis: '48%', flexGrow: 1, backgroundColor: P.surface, borderWidth: 1, borderColor: P.border, borderRadius: 12, padding: 9 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T size={12.5} w="bold">{`${t.no}화방`}</T>
              <Badge bg={t.state === '꽃 · 착과' ? P.warn : t.state === '수확' ? P.accent : t.state === '익는 중' ? P.heat : t.state === '초록 열매' ? P.good : '#3A4A3D'} fg={t.state === '아직' ? P.sub : P.ink}>{t.state}</Badge>
            </View>
            <T size={10.5} color={P.mute}>{`꽃 ${md(t.flowerDate)}${t.harvestDate ? ` · 수확 ${md(t.harvestDate)}` : ''}`}</T>
            {t.malformed > 0 || t.cracked > 0 ? <T size={10.5} color={P.bad}>{`기형과 ${(t.malformed * 100).toFixed(1)}% · 열과 ${(t.cracked * 100).toFixed(1)}%`}</T> : null}
          </View>
        ))}
      </View>
      <Card tone={outbreak ? 'bad' : undefined}>
        <SectionTitle right={<Badge bg={outbreak ? P.bad : P.accent}>{outbreak ? '발생' : '이번 주'}</Badge>}>병해충</SectionTitle>
        {result.risks.length ? result.risks.map((r) => <RiskBar key={r.id} name={r.name} kind={r.pest ? '해충' : '병'} value={r.value} />) : <T size={12} color={P.mute}>위험한 병해충이 없어요.</T>}
        {result.pestText ? <T size={11.5} color={P.sub}>{result.pestText}</T> : null}
        {outbreak ? (
          <View style={{ gap: 6, marginTop: 8 }}>
            <PestOption on={pestPick === (isPest ? 'pestControl' : 'fungicide')} title={isPest ? '해충 방제 (살충제)' : '병 방제 (살균제)'} sub={isPest ? '진딧물·총채벌레·가루이·응애를 줄여요 · 일손 1' : '곰팡이병·역병을 줄여요 · 일손 1'} cost="3만 9,500원" onPress={() => setPestPick(isPest ? 'pestControl' : 'fungicide')} />
            <PestOption on={pestPick === 'watch'} title="다음 주는 지켜보기" sub={`돈은 안 들지만 피해가 쌓여요${pestRisk ? ` · 지금 위험 ${pestRisk}` : ''}`} cost="0원" onPress={() => setPestPick('watch')} />
          </View>
        ) : null}
      </Card>
    </>
  );
}

function PestOption({ on, title, sub, cost, onPress }: { on: boolean; title: string; sub: string; cost: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ borderWidth: 1, borderColor: on ? P.accent : P.border2, backgroundColor: on ? '#1E2B21' : 'transparent', borderRadius: 10, padding: 10, flexDirection: 'row', justifyContent: 'space-between' }}>
      <View style={{ flex: 1 }}>
        <T size={13} w="bold">{title}</T>
        <T size={10.5} color={P.mute}>{sub}</T>
      </View>
      <T size={12} w="bold">{cost}</T>
    </Pressable>
  );
}

function TempChart({ my, record, outside, upto, startDate }: { my: (number | null)[]; record: (number | null)[]; outside: number[]; upto: number; startDate: string }) {
  const labels = Array.from({ length: 7 }, (_, i) => DAYS[new Date(addDays(startDate, i) + 'T00:00:00Z').getUTCDay()]);
  const W = 340, H = 120, L = 26, B = 16;
  const lo = -8, hi = 36;
  const X = (i: number) => L + (i / 167) * (W - L - 4);
  const Y = (v: number) => H - B - ((v - lo) / (hi - lo)) * (H - B - 6);
  const path = (get: (i: number) => number | null) => {
    let d = '';
    for (let i = 0; i <= upto; i++) { const v = get(i); if (v === null) continue; d += `${d ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)} `; }
    return d;
  };
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 4 }}>
        <T size={10.5} color={P.accent}>━ 내 온실</T>
        <T size={10.5} color={P.mute}>┅ 기준 기록</T>
        <T size={10.5} color={P.cool}>━ 바깥(기상청)</T>
      </View>
      <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
        {Array.from({ length: 7 }, (_, d) => <Rect key={d} x={X(d * 24 - 6)} y={6} width={X(13) - X(0)} height={H - B - 6} fill="#0B130E" opacity={d === 0 ? 0 : 1} />)}
        {[0, 10, 20, 30].map((v) => (
          <Line key={v} x1={L} x2={W - 4} y1={Y(v)} y2={Y(v)} stroke={v === 10 ? '#5A2A20' : '#23382A'} strokeDasharray={v === 10 ? '4 3' : undefined} />
        ))}
        {[0, 10, 20, 30].map((v) => <SvgText key={`t${v}`} x={2} y={Y(v) + 3} fontSize={9} fill="#76877A" fontFamily={FontFamily.regular}>{`${v}℃`}</SvgText>)}
        <Path d={path((i) => outside[i] ?? null)} stroke={P.cool} strokeWidth={1.4} fill="none" />
        <Path d={path((i) => record[i * 2])} stroke={P.mute} strokeWidth={1.2} strokeDasharray="3 3" fill="none" />
        <Path d={path((i) => my[i * 2])} stroke={P.accent} strokeWidth={2} fill="none" />
        <Line x1={X(upto)} x2={X(upto)} y1={6} y2={H - B} stroke="#E8EFE4" strokeWidth={0.8} opacity={0.5} />
        {labels.map((d, i) => <SvgText key={d + i} x={X(i * 24 + 12)} y={H - 3} fontSize={9} fill="#76877A" textAnchor="middle" fontFamily={FontFamily.regular}>{d}</SvgText>)}
      </Svg>
    </View>
  );
}
