/**
 * 3 1주 진행 · 실측 재생 (담당: 최준원) — 화면 시안 "3 1주 진행 · 실측 재생" 그대로
 * 한 주를 1시간씩 재생. 온실과 "내 토마토"가 함께 움직이고, 이슈가 생기면 멈춰서 대응을 고름.
 * 주가 끝나면 엔진으로 생육·병해충을 계산해 이번 주 정리를 보여 주고, 병해충이 발생했으면 방제를 고름.
 * 12-14: 고른 선택지에 필요한 장비가 없으면 그 선택지에 "설치 포함" 줄과 설치비가 붙고, 고르면 장비를 함께 들임
 * (시안 "위기 선택지에서 장비 들이기", src/sim/event-equipment.ts). 선택지 이름·설명·결과 글은 그대로.
 */
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { FontFamily } from '@/constants/theme';
import { getChoices, type EventChoice, type WeekEvent } from '@/engine';
import { won, type BuyKey } from '@/sim/farm-plan';
import { buyLabel, buyResult, missingFor } from '@/sim/event-equipment';
import { addDays, controlsOf, CURTAIN_OUT_BELOW, findIssue, heaterName, isNightSlot, md, simulateWeek, sumHeat } from '@/sim/greenhouse';
import { workText } from '@/sim/hand-work';
import { regionOf } from '@/sim/regions';
import { seasonData, trussViews, type PestPlan, type TrussView, type WeekResult } from '@/sim/season';
import { useFarm } from '@/sim/store';

import { GreenhouseArt } from './greenhouse-art';
import { doorOf, frameBox, shapeOf } from './house-geo';
import { HomeBtn } from './home-btn';
import { LivePlant } from './plant-card';
import { Button, P, Screen, T, useArtLayout, useThemeMode } from './ui';
import { ZoomArt } from './zoom-art';

const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
const C_MINE = '#D9792E', C_REAL = '#6FAE48', C_OUT = '#3E9BD6';
const dow = (date: string) => DAYS[new Date(date + 'T00:00:00Z').getUTCDay()];
const dayNum = (date: string) => Number(date.slice(8, 10));

/** 내 토마토 패널 한 줄: 지금 진행 중인 화방 둘 */
function plantNote(ts: TrussView[]) {
  const word: Record<TrussView['state'], string> = { 아직: '', 꽃눈: '꽃눈', '꽃 · 착과': '꽃 핌', '초록 열매': '열매 맺는 중', '익는 중': '익는 중', 수확: '수확 중' };
  const live = ts.filter((t) => t.state !== '아직');
  if (!live.length) return '뿌리 내리는 중';
  return live.slice(-2).reverse().map((t) => `${t.no}화방 ${word[t.state]}${t.state === '꽃눈' ? ` (${md(t.flowerDate)} 개화 예정)` : ''}`).join(' · ');
}

export default function ReplayScreen() {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  useThemeMode();
  const f = useFarm();
  const { artW, artH, wide } = useArtLayout(240 / 390);
  // 주를 마치면 들인 장비가 plan에 더해지므로, 이 화면은 처음 연 때의 plan을 계속 씀
  const [plan] = useState(f.plan);
  const data = useMemo(() => seasonData(plan), [plan]);
  // 주를 마치면 store의 weekIndex가 다음 주로 넘어가므로, 이 화면은 처음 연 주를 계속 씀
  const [idx] = useState(f.weekIndex);
  const week = data.weeks[idx];
  const [h, setH] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [choice, setChoice] = useState<EventChoice>();
  const [buy, setBuy] = useState<BuyKey[]>([]);
  const [result, setResult] = useState<WeekResult>();
  const [pestPick, setPestPick] = useState<PestPlan | 'watch' | undefined>();
  const doneRef = useRef(false);

  const base = useMemo(() => (week ? simulateWeek(week, idx, plan, f.setpoints, data.weather) : null), [week, idx, plan, f.setpoints, data.weather]);
  const issue = useMemo(() => (base ? findIssue(base) : null), [base]);
  const my = useMemo(
    () => (week && base ? (choice && issue ? simulateWeek(week, idx, plan, f.setpoints, data.weather, { choice, fromSlot: issue.slot }) : base) : null),
    [week, base, choice, issue, idx, plan, f.setpoints, data.weather],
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
    const r = f.finishWeek(my, choice && issue ? { choice, title: issue.title } : undefined, buy);
    setResult(r);
  }, [h, my, choice, issue, f, buy]);

  if (!week || !my || !base) {
    return (
      <Screen footer={<Button label="처음으로" onPress={() => router.replace('/')} />}>
        <View style={{ padding: 20 }}><T size={20} w="bold">진행할 주가 없어요</T></View>
      </Screen>
    );
  }

  const slot = h * 2;
  // 농가 기록이 비어 이웃 농가·기상청 등으로 채운 시각 (서우님 데이터 estimated[])
  const estNow = !!data.estimated[idx]?.[h];
  const day = Math.floor(h / 24), hr = h % 24;
  const night = isNightSlot(slot);
  const date = addDays(week.startDate, day);
  const ctl = controlsOf(plan);
  const shape = shapeOf(plan);
  const door = doorOf(shape, frameBox(artW, artH));
  const sp = f.setpoints;
  const mineNow = my.temp[slot] ?? 0;
  const outNow = my.outside[h] ?? 0;
  const humNow = Math.round(my.humidity[slot] ?? 0);
  const raw = week.temp[slot] ?? 0;
  const heatOn = ctl.heater && sp.heatNight !== null && raw < sp.heatNight;
  const vent = my.vent[slot] ?? 0;
  const hName = heaterName(plan);
  const curtainOn = night && ctl.curtain && sp.curtainAuto && outNow < CURTAIN_OUT_BELOW;
  const cost = sumHeat(my, slot);
  const trussesNow = trussViews(f.core.growth, date);
  const prog = Math.min(1, 0.3 + (0.7 * (idx + h / 168)) / 8);
  const prev = f.results.at(-1);
  const bugs = (prev?.outbreaks.length ?? 0) > 0 && f.pestPlan === null;
  const done = !!result;

  const badges: { text: string; bg: string }[] = [];
  if (vent) badges.push({ text: `천창 ${Math.round(vent * 100)}% 열림`, bg: P.warnFill });
  if (curtainOn) badges.push({ text: '보온커튼 닫힘', bg: '#ECDCB4' });
  if (heatOn) badges.push({ text: `${hName} 가동 · 목표 ${sp.heatNight}℃`, bg: P.heatFill });

  // 온실 기록 (시안: 천창 열림·커튼 닫힘·히트펌프 가동·꽃 핌·10℃ 아래·이슈)
  const stamp = (i: number) => { const d = addDays(week.startDate, Math.floor(i / 24)); return `${md(d)}(${dow(d)}) ${String(i % 24).padStart(2, '0')}시`; };
  const log: { t: string; text: string; c: string }[] = [];
  // 주를 마치면 store의 work가 비워지지만 기록은 정리 화면에서 숨겨지므로 여기서는 재생 중에만 씀
  if (workText(f.work)) log.push({ t: stamp(0), text: `온실에서 직접 한 일 · ${workText(f.work)}`, c: P.accent });
  for (let i = 0; i <= h; i++) {
    const s = i * 2, out = my.outside[i] ?? 99;
    const r0 = week.temp[s] ?? 0, r1 = i > 0 ? (week.temp[s - 2] ?? 0) : 0;
    if (my.vent[s] > 0 && !(i > 0 && my.vent[s - 2] > 0)) log.push({ t: stamp(i), text: my.early[s] ? `햇빛이 강해 미리 환기 · 실내 ${r0.toFixed(1)}℃` : `천창 자동 열림 · 실내 ${r0.toFixed(1)}℃`, c: P.warn });
    if (my.shade?.[s] && !(i > 0 && my.shade[s - 2])) log.push({ t: stamp(i), text: `차광 스크린 자동으로 침 · ${sp.shadeAbove}℃ 넘음`, c: P.warn });
    if (ctl.curtain && sp.curtainAuto && isNightSlot(s) && out < CURTAIN_OUT_BELOW && !(i > 0 && isNightSlot(s - 2) && (my.outside[i - 1] ?? 99) < CURTAIN_OUT_BELOW)) log.push({ t: stamp(i), text: '보온커튼 자동으로 닫힘', c: '#ECDCB4' });
    if (ctl.heater && sp.heatNight !== null && r0 < sp.heatNight && !(i > 0 && r1 < sp.heatNight)) log.push({ t: stamp(i), text: `${hName} 가동 · 목표 ${sp.heatNight}℃ (실측 ${r0.toFixed(1)}℃)`, c: P.heat });
    if (i % 24 === 9) trussesNow.forEach((t) => { if (t.flowerDate === addDays(week.startDate, Math.floor(i / 24))) log.push({ t: stamp(i), text: `${t.no}화방 꽃이 피기 시작했어요`, c: P.warn }); });
    const m0 = my.temp[s], m1 = i > 0 ? my.temp[s - 2] : null;
    if (m0 !== null && m0 < 10 && (m1 === null || m1 >= 10)) log.push({ t: stamp(i), text: '실내 10℃ 아래 · 토마토 생육 멈춤', c: P.bad });
    if (issue && s === issue.slot - (issue.slot % 2)) log.push({ t: stamp(i), text: choice ? `${issue.title} · ${choice.label}` : issue.title, c: P.bad });
  }

  const weekChoices = issue ? getChoices({ kind: issue.kind } as WeekEvent) : [];
  const outbreak = result && result.outbreaks.length ? result.outbreaks[0] : null;
  const needPest = !!outbreak && pestPick === undefined;
  const lastWeek = f.weekIndex >= f.totalWeeks;

  // 패널·정리 문구
  const note = plantNote(trussesNow);
  const flowering = trussesNow.some((t) => t.state === '꽃 · 착과');
  const pestNow = result ?? prev;
  const topRisk = pestNow?.risks[0];
  const pestLine = outbreak
    ? { text: `${outbreak} 발생 · 방제를 골라 주세요`, c: P.bad }
    : result?.calmed?.length
      ? { text: `${result.calmed.join('·')} 진정됐어요 · 이미 상한 잎은 새 잎이 나며 회복`, c: P.accent }
    : topRisk
      ? { text: `${topRisk.value >= 40 ? '주의' : '안전'} · ${topRisk.name} ${topRisk.value}`, c: topRisk.value >= 70 ? P.bad : topRisk.value >= 40 ? P.warn : P.accent }
      : { text: '안전', c: P.accent };

  const fixed = (
    <View>
          <View style={{ paddingTop: 14, paddingHorizontal: 20, paddingBottom: 6, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <HomeBtn />
              <View style={{ flexShrink: 1 }}>
              <T size={11} w="medium" color={P.mute} style={{ letterSpacing: 1 }}>
                {`STEP 2 / 4 · ${regionOf(plan.region).name.split(' ').at(-1)} ${plan.mode === 'rent' || plan.structure === 'multi' ? '연동' : '단동'}온실 실측 재생`}
              </T>
              <T size={20} w="bold">
                {`${week.week}주차 `}
                <T size={13} w="medium" color={P.mute}>{`/ ${f.totalWeeks}주 · ${Number(week.startDate.slice(5, 7))}월 ${dayNum(week.startDate)}일~${dayNum(addDays(week.startDate, 6))}일`}</T>
              </T>
              </View>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <T size={18} w="bold" color={night ? P.cool : P.warn}>{`${dow(date)} ${String(hr).padStart(2, '0')}:00`}</T>
              <T size={11} color={P.mute}>{done ? '이번 주 끝' : paused ? '이슈 발생 · 멈춤' : playing ? '재생 중 · 1시간씩' : '일시 정지'}</T>
            </View>
          </View>

          <View style={{ width: artW, alignSelf: 'center' }}>
          <ZoomArt
            width={artW}
            height={artH}
            rounded={wide}
            door={door}
            // 재생 중에 들어가면 그 주 설정이 바뀌어 재생이 다시 계산되므로, 주를 마친 뒤(다음 주 온실)에만
            onEnter={Platform.OS === 'web' && done ? () => router.push('/inside') : undefined}
            render={(vb, zoom, cam) => (
              <GreenhouseArt
                width={artW}
                height={artH}
                shape={shape}
                vb={vb}
                zoom={zoom}
                cam={cam}
                state={{ heater: ctl.heater, hasCurtain: ctl.curtain, fan: plan.mode === 'rent' || plan.equip.fan, co2: plan.mode === 'rent' || plan.equip.co2, shade: !!my.shade?.[slot], hour: hr + 0.5, heatOn, vent, watering: hr >= 8 && hr < 16, curtain: curtainOn, prog, trusses: trussesNow, bugs, humid: humNow >= 90 }}
              />
            )}>
            {paused && issue ? (
              <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 56, alignItems: 'center' }}>
                <View style={{ backgroundColor: P.badFill, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999 }}>
                  <T size={13} w="bold" color={P.ink}>{`돌발 상황 · ${issue.title}`}</T>
                </View>
              </View>
            ) : null}
            <View pointerEvents="none" style={{ position: 'absolute', left: 12, top: 10, gap: 4, alignItems: 'flex-start' }}>
              {badges.map((b) => (
                <View key={b.text} style={{ backgroundColor: b.bg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
                  <T size={11} w="bold" color={P.ink}>{b.text}</T>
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
        done ? (
          <>
            <Button
              kind="ghost"
              label={lastWeek ? '처음으로' : '다음 주 설정'}
              disabled={needPest}
              onPress={() => {
                f.setPestPlan(pestPick && pestPick !== 'watch' ? pestPick : null);
                router.replace(lastWeek ? '/' : '/setup');
              }}
            />
            <Button
              label={needPest ? '방제를 먼저 골라 주세요' : lastWeek ? '창업 판단 리포트' : '결과 미리 보기'}
              disabled={needPest}
              style={{ flex: 1.3 }}
              onPress={() => {
                f.setPestPlan(pestPick && pestPick !== 'watch' ? pestPick : null);
                router.replace('/report');
              }}
            />
          </>
        ) : (
          <>
            <Button label={paused ? '대응을 골라 주세요' : playing ? '일시 정지' : '계속 재생'} disabled={paused} onPress={() => setPlaying(!playing)} style={{ minHeight: 50 }} />
            <Button kind="ghost" label={speed === 1 ? '1배' : '4배'} onPress={() => setSpeed(speed === 1 ? 4 : 1)} style={{ flexGrow: 0, flexShrink: 0, flexBasis: 72, minHeight: 50 }} />
          </>
        )
      }>
      <View style={{ paddingTop: 8, paddingHorizontal: 16 }}>
        {paused && issue ? (
          <View style={{ backgroundColor: P.badBg, borderWidth: 1, borderColor: P.badBd, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <View style={{ backgroundColor: P.badFill, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5 }}>
                <T size={10} w="bold" color={P.ink}>재생 멈춤</T>
              </View>
              <T size={13} w="bold">{`${issue.title} · 바깥 ${outNow.toFixed(1)}℃ (농가 바깥 센서${estNow ? ' · 추정' : ''})`}</T>
            </View>
            <T size={11.5} color={P.sub} style={{ marginTop: 4, lineHeight: 17 }}>{`${issue.detail} 실제 농부는 이때 실내를 ${raw.toFixed(1)}℃로 두었어요. 어떻게 할까요?`}</T>
            <View style={{ gap: 5, marginTop: 8 }}>
              {weekChoices.map((c) => {
                const need = missingFor(plan, issue.kind, c.id);
                const lb = need.length ? buyLabel(plan, need) : null;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => { setBuy(need); setChoice(c); setPlaying(true); }}
                    style={{ minHeight: 44, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: P.badBtnBd, backgroundColor: P.badBtn }}>
                    <View style={{ flex: 1 }}>
                      <T size={13} w="bold">{c.label}</T>
                      <T size={10.5} color={P.sub}>{c.summary}</T>
                      {lb ? (
                        <View style={{ alignSelf: 'flex-start', marginTop: 4, paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, backgroundColor: P.warnChip }}>
                          <T size={10.5} color={P.warn}>{lb.text}</T>
                        </View>
                      ) : null}
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <T size={12} w="bold">{c.cost ? `+${won(c.cost)}` : '+0원'}</T>
                      {lb ? <T size={10.5} w="bold" color={P.warn}>{lb.cost}</T> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

      </View>

      <View style={{ flexDirection: 'row', gap: 3, paddingTop: 8, paddingHorizontal: 16 }}>
        {Array.from({ length: 7 }, (_, i) => {
          const d = addDays(week.startDate, i), on = i === day;
          return (
            <View key={d} style={{ flex: 1, alignItems: 'center', paddingVertical: 3, borderRadius: 6, backgroundColor: on ? P.accent : i < day ? P.track : P.surface2 }}>
              <T size={11} w={on ? 'bold' : 'medium'} color={on ? P.onAccent : i < day ? P.mute : P.dim}>{`${dow(d)} ${dayNum(d)}`}</T>
            </View>
          );
        })}
      </View>

      <View style={{ paddingTop: 8, paddingHorizontal: 16, flexDirection: 'row', gap: 6 }}>
        {[
          { name: estNow ? '내 온실 · 추정' : '내 온실', value: `${mineNow.toFixed(1)}℃`, state: mineNow < 10 ? '생육 멈춤' : mineNow < 13 ? '조금 낮음' : mineNow > 28 ? '고온' : '적정', color: mineNow < 10 || mineNow > 28 ? P.bad : mineNow < 13 ? P.warn : P.accent },
          { name: '바깥', value: `${outNow.toFixed(1)}℃`, state: estNow ? '추정 구간' : `${regionOf(plan.region).name.split(' ').at(-1)} 농가 센서`, color: estNow ? P.warn : P.mute },
          { name: '습도', value: `${humNow}%`, state: humNow >= 90 ? '병 주의' : '적정', color: humNow >= 90 ? P.warn : P.accent },
          { name: '난방비', value: won(cost), state: '이번 주 누적', color: P.mute },
        ].map((x) => (
          <View key={x.name} style={{ flex: 1, backgroundColor: P.surface, borderWidth: 1, borderColor: P.border, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 8 }}>
            <T size={10} color={P.mute}>{x.name}</T>
            <T size={15} w="bold" numberOfLines={1}>{x.value}</T>
            <T size={10} color={x.color} numberOfLines={1}>{x.state}</T>
          </View>
        ))}
      </View>

      {/* 내 토마토: 재생 시각대로 자라는 한 포기 (PC는 오른쪽 빈 곳, 휴대폰은 센서 아래) */}
      <View style={{ marginTop: 8, marginHorizontal: 16, backgroundColor: P.surface, borderWidth: 1, borderColor: P.border, borderRadius: 12, padding: 10, flexDirection: 'row', gap: 12 }}>
          <View style={{ borderRadius: 10, overflow: 'hidden', backgroundColor: P.surface2 }}>
            <LivePlant trusses={trussesNow} date={date} hour={hr + 0.5} vitality={f.core.growth.vitality} water={f.core.growth.water} bugs={bugs} width={wide ? 210 : 150} height={wide ? 250 : 210} />
          </View>
          <View style={{ flex: 1, gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <T size={15} w="bold">내 토마토</T>
              <T size={11} color={P.mute}>{`${md(date)} ${String(hr).padStart(2, '0')}시`}</T>
            </View>
            <T size={12} color={flowering ? P.warn : P.sub} style={{ lineHeight: 17 }}>{note}</T>
            {[
              { name: '활력', v: f.core.growth.vitality, c: f.core.growth.vitality < 40 ? P.bad : f.core.growth.vitality < 60 ? P.warn : P.accent },
              { name: '흙 수분', v: f.core.growth.water, c: f.core.growth.water < 30 || f.core.growth.water > 85 ? P.warn : P.cool },
            ].map((b) => (
              <View key={b.name} style={{ gap: 3 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <T size={11} color={P.mute}>{b.name}</T>
                  <T size={11} w="bold" color={b.c}>{Math.round(b.v)}</T>
                </View>
                <View style={{ height: 6, borderRadius: 3, backgroundColor: P.track, overflow: 'hidden' }}>
                  <View style={{ width: `${Math.max(2, Math.min(100, b.v))}%`, height: 6, backgroundColor: b.c }} />
                </View>
              </View>
            ))}
            <T size={11.5} w="bold" color={pestLine.c}>{`● 병해충 ${pestLine.text}`}</T>
            <View style={{ gap: 3 }}>
              {trussesNow.filter((t) => t.state !== '아직').slice(-4).reverse().map((t) => (
                <View key={t.no} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <T size={11} color={P.sub}>{`${t.no}화방 · ${t.state}`}</T>
                  <T size={11} color={P.mute}>{t.state === '꽃눈' ? `${md(t.flowerDate)} 개화` : t.harvestDate && t.state !== '수확' ? `${md(t.harvestDate)} 수확 예정` : t.state === '수확' ? '수확 끝' : ''}</T>
                </View>
              ))}
            </View>
          </View>
        </View>

      <View style={{ marginTop: 8, marginHorizontal: 16, backgroundColor: P.surface, borderWidth: 1, borderColor: P.border, borderRadius: 12, paddingTop: 8, paddingHorizontal: 8, paddingBottom: 4 }}>
        <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 4, paddingBottom: 2 }}>
          <Legend color={C_MINE} label="내 온실" />
          <Legend color={C_REAL} label="실제 농부 기록" dashed />
          <Legend color={C_OUT} label="바깥(농가 센서)" />
        </View>
        <TempChart my={my.temp} record={week.temp} outside={my.outside} upto={h} startDate={week.startDate} />
      </View>

      <View style={{ paddingTop: 8, paddingHorizontal: 16, gap: 6 }}>
        {!done && !paused ? (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T size={12} w="bold">온실 기록</T>
              <T size={12} color={P.mute}>
                이번 주 전기 난방비 <T size={12} w="bold">{won(cost)}</T>
              </T>
            </View>
            {(log.length ? log.slice(-6).reverse() : [{ t: stamp(0), text: `이번 주 재생 시작 · 밤 ${sp.heatNight === null ? '난방 끔' : `${sp.heatNight}℃`}${ctl.curtain && sp.curtainAuto ? ' · 커튼 자동' : ''}`, c: P.sub }]).map((e, i) => (
              <View key={`${e.t}${e.text}${i}`} style={{ flexDirection: 'row', gap: 8 }}>
                <T size={12} color={P.faint} style={{ width: 84 }}>{e.t}</T>
                <T size={12} color={e.c} style={{ flex: 1 }}>{e.text}</T>
              </View>
            ))}
          </>
        ) : null}

        {result ? (
          <WeekSummary
            result={result}
            choice={choice}
            outbreak={outbreak}
            pestLine={pestLine}
            pestPick={pestPick}
            setPestPick={setPestPick}
            next={data.weeks[idx + 1]}
            nextTrusses={data.weeks[idx + 1] ? trussViews(f.core.growth, data.weeks[idx + 1].startDate) : []}
            heatNight={sp.heatNight}
            heatLabel={controlsOf(plan).heaterKind === 'oil' ? '등유 난방비' : '전기 난방비'}
            buyText={buy.length ? buyResult(plan, buy) : ''}
          />
        ) : null}
      </View>
    </Screen>
  );
}

function Legend({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <View style={{ width: 12, height: dashed ? 0 : 2, backgroundColor: dashed ? 'transparent' : color, borderTopWidth: dashed ? 2 : 0, borderColor: color, borderStyle: dashed ? 'dashed' : 'solid' }} />
      <T size={10.5} color={P.sub}>{label}</T>
    </View>
  );
}

function WeekSummary({ result, choice, outbreak, pestLine, pestPick, setPestPick, next, nextTrusses, heatNight, heatLabel, buyText }: {
  result: WeekResult; choice?: EventChoice; outbreak: string | null; pestLine: { text: string; c: string };
  pestPick: PestPlan | 'watch' | undefined; setPestPick: (p: PestPlan | 'watch') => void;
  next?: { startDate: string; temp: (number | null)[] }; nextTrusses: TrussView[]; heatNight: number | null;
  heatLabel: string; buyText: string;
}) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  // 지금 가장 위험한 발생이 해충인지 (12-23: 예전엔 상위 3개 점수에서만 찾아 못 찾으면 해충으로 봐서 병에 살충제를 권함)
  const isPest = result.outbreakIsPest?.[0] ?? result.risks.find((r) => r.name === outbreak)?.pest ?? true;
  const verdict = result.coldHours > 0
    ? `실내가 ${result.minTemp.toFixed(1)}℃까지 내려가 ${result.coldHours}시간 생육이 멈췄어요.${heatNight === null ? ' 난방비는 아꼈어요.' : ''}`
    : result.minTemp < 15
      ? '생육이 멈추는 10℃ 아래로는 안 내려갔어요. 적정 밤 온도(15~17℃)보다 낮아 착과가 조금 늦어질 수 있어요.'
      : '밤 15℃ 이상을 지켜 저온 피해가 없었어요.';
  const hot = result.hotHours > 0 ? ` 낮 30℃ 넘은 시간 ${result.hotHours}시간.` : '';
  const bad = result.changes.some((c) => c.includes('+'));
  const growLine = [...result.milestones, ...result.changes].join(' · ') || `${result.stage} · 큰 변화 없음`;
  let tip = '마지막 주예요. 리포트에서 이번 작기를 돌아봐요.';
  if (next) {
    const nightMin = Math.min(...next.temp.filter((v, i): v is number => v !== null && isNightSlot(i)));
    const fl = nextTrusses.find((t) => t.state === '꽃 · 착과' || t.state === '꽃눈');
    tip = `다음 주(${md(next.startDate)}~) 실제 농부 기록의 밤 최저 ${nightMin.toFixed(1)}℃.`;
    if (fl && nightMin < 13) tip += ` ${fl.no}화방이 꽃 피는 때라 밤 13℃ 이상을 지키면 기형과를 줄일 수 있어요.`;
    else if (nightMin < 10) tip += ' 밤 난방을 켜 두면 생육이 멈추지 않아요.';
    else tip += ' 큰 추위는 없어 보여요.';
  }
  return (
    <View style={{ backgroundColor: P.surface, borderWidth: 1, borderColor: P.border2, borderRadius: 14, padding: 12 }}>
      <T size={14} w="bold">이번 주 정리</T>
      <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
        {[
          { name: result.opex ? `이번 주 운영비 (${heatLabel} ${won(result.heatWon)} 포함)` : heatLabel, v: won(result.opex?.total ?? result.heatWon), c: P.text },
          { name: '내 온실 최저', v: `${result.minTemp.toFixed(1)}℃`, c: result.minTemp < 10 ? P.bad : P.accent },
          { name: '생육 멈춘 시간', v: `${result.coldHours}시간`, c: result.coldHours ? P.bad : P.accent },
        ].map((s) => (
          <View key={s.name} style={{ flex: 1, backgroundColor: P.bg, borderRadius: 10, paddingVertical: 7, paddingHorizontal: 8 }}>
            <T size={10} color={P.mute}>{s.name}</T>
            <T size={15} w="bold" color={s.c}>{s.v}</T>
          </View>
        ))}
      </View>
      <T size={12} color={P.sub} style={{ marginTop: 8, lineHeight: 18 }}>{`${choice ? `${choice.result} ` : ''}${verdict}${hot}`}</T>
      {buyText ? (
        <View style={{ marginTop: 8, paddingVertical: 7, paddingHorizontal: 9, borderRadius: 9, backgroundColor: P.noteBg }}>
          <T size={11.5} color={P.noteText} style={{ lineHeight: 17 }}>{buyText}</T>
        </View>
      ) : null}
      <View style={{ gap: 4, marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: P.border }}>
        <T size={11.5}><T size={11.5} color={P.mute}>작물 </T><T size={11.5} color={bad ? P.bad : P.accent}>{growLine}</T></T>
        <T size={11.5}><T size={11.5} color={P.mute}>병해충 </T><T size={11.5} color={pestLine.c}>{`${pestLine.text}${!outbreak && result.risks[0] && result.risks[0].value < 40 ? ' (주의 40부터)' : ''}`}</T></T>
        {result.handWork?.map((w) => <T key={w} size={11.5}><T size={11.5} color={P.mute}>직접 한 일 </T><T size={11.5} color={P.sub}>{w}</T></T>)}
        <T size={11.5}><T size={11.5} color={P.mute}>다음 주 </T><T size={11.5} color={P.sub}>{tip}</T></T>
      </View>
      {outbreak ? (
        <View style={{ gap: 6, marginTop: 10 }}>
          <PestOption on={pestPick === (isPest ? 'pestControl' : 'fungicide')} title={isPest ? '해충 방제 (살충제)' : '병 방제 (살균제)'} sub={isPest ? '진딧물·총채벌레·가루이·응애를 줄여요' : '곰팡이병·역병을 줄여요'} cost="3만 9,500원" onPress={() => setPestPick(isPest ? 'pestControl' : 'fungicide')} />
          <PestOption on={pestPick === 'watch'} title="다음 주는 지켜보기" sub="돈은 안 들지만 피해가 쌓여요" cost="0원" onPress={() => setPestPick('watch')} />
        </View>
      ) : null}
    </View>
  );
}

function PestOption({ on, title, sub, cost, onPress }: { on: boolean; title: string; sub: string; cost: string; onPress: () => void }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  return (
    <Pressable onPress={onPress} style={{ minHeight: 44, borderWidth: 1, borderColor: on ? P.accent : P.border2, backgroundColor: on ? P.track : 'transparent', borderRadius: 10, paddingVertical: 6, paddingHorizontal: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <View style={{ flex: 1 }}>
        <T size={13} w="bold">{title}</T>
        <T size={10.5} color={P.mute}>{sub}</T>
      </View>
      <T size={12} w="bold">{cost}</T>
    </Pressable>
  );
}

/** 시안 그래프: −6~28℃, 0·10·20℃ 눈금, 10℃ 생육 정지선, 밤 띠, 지금 시각 점 */
function TempChart({ my, record, outside, upto, startDate }: { my: (number | null)[]; record: (number | null)[]; outside: number[]; upto: number; startDate: string }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  const all = [...my, ...record, ...outside].filter((v): v is number => v !== null);
  const lo = Math.min(-6, Math.floor(Math.min(...all) / 2) * 2), hi = Math.max(28, Math.ceil(Math.max(...all) / 2) * 2);
  const X = (i: number) => 22 + (i / 167) * 318;
  const Y = (v: number) => 122 - ((v - lo) / (hi - lo)) * 118;
  const path = (get: (i: number) => number | null) => {
    let d = '';
    for (let i = 0; i <= upto; i++) { const v = get(i); if (v === null) continue; d += `${d ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)} `; }
    return d;
  };
  const bands: { x: number; w: number }[] = [];
  for (let d = 0; d < 7; d++) { const s = d * 24 - 6, e = d * 24 + 7; bands.push({ x: X(Math.max(0, s)), w: X(Math.min(167, e)) - X(Math.max(0, s)) }); }
  bands.push({ x: X(162), w: X(167) - X(162) });
  const grid = [0, 10, 20, 30].filter((v) => v > lo && v < hi);
  const mineNow = my[upto * 2], outNow = outside[upto];
  return (
    <Svg width="100%" height={136} viewBox="0 0 342 136">
      {grid.map((v) => (
        <Line key={v} x1={22} x2={340} y1={Y(v)} y2={Y(v)} stroke={P.border} strokeWidth={1} />
      ))}
      {grid.map((v) => <SvgText key={`t${v}`} x={18} y={Y(v) + 3} fontSize={9} fill={P.faint} textAnchor="end" fontFamily={FontFamily.regular}>{`${v}℃`}</SvgText>)}
      <Line x1={22} x2={340} y1={Y(10)} y2={Y(10)} stroke={P.warn} strokeWidth={1} strokeDasharray="3 3" opacity={0.7} />
      <SvgText x={26} y={Y(10) - 3} fontSize={9} fill={P.warn} fontFamily={FontFamily.regular}>10℃ 아래면 생육 정지</SvgText>
      {bands.map((b, i) => <Rect key={i} x={b.x} y={4} width={b.w} height={118} fill={P.night} opacity={0.55} />)}
      <Path d={path((i) => outside[i] ?? null)} stroke={C_OUT} strokeWidth={2} fill="none" strokeLinejoin="round" />
      <Path d={path((i) => record[i * 2])} stroke={C_REAL} strokeWidth={1.5} strokeDasharray="4 3" fill="none" strokeLinejoin="round" />
      <Path d={path((i) => my[i * 2])} stroke={C_MINE} strokeWidth={2} fill="none" strokeLinejoin="round" />
      <Line x1={X(upto)} x2={X(upto)} y1={4} y2={122} stroke={P.cursor} strokeWidth={1} opacity={0.5} />
      {mineNow != null ? <Circle cx={X(upto)} cy={Y(mineNow)} r={4} fill={C_MINE} stroke={P.surface} strokeWidth={2} /> : null}
      {outNow != null ? <Circle cx={X(upto)} cy={Y(outNow)} r={4} fill={C_OUT} stroke={P.surface} strokeWidth={2} /> : null}
      {Array.from({ length: 7 }, (_, i) => (
        <SvgText key={i} x={X(i * 24 + 12)} y={133} fontSize={9} fill={P.faint} textAnchor="middle" fontFamily={FontFamily.regular}>{dow(addDays(startDate, i))}</SvgText>
      ))}
    </Svg>
  );
}
