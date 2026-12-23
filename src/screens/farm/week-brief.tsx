/**
 * 이번 주 설정 화면 아래 카드 (12-22): ① 이번 주 바깥 날씨 7일 ② 이 설정이면 이번 주는(예상)
 * 실제 농부가 예보를 보고 설정을 정하듯. 위기(고습 몇 시간 등)는 미리 알려 주지 않으려고 기온·날씨·난방·환기만 보여 줌
 */
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import type { FarmPlan } from '@/sim/farm-plan';
import { won } from '@/sim/farm-plan';
import { addDays, controlsOf, isNightSlot, SETPOINT_OPTIONS, simulateWeek, sumHeat, type MyWeek, type Setpoints } from '@/sim/greenhouse';
import type { WeekData } from '@/engine';
import { weekOpex } from '@/sim/opex';
import { P, T } from './ui';

const DAY = ['일', '월', '화', '수', '목', '금', '토'];
const COLD = '#3B8FD0';

type Weather = { temp: (number | null)[]; solar: (number | null)[] };

/** 하루 일사량(MJ/㎡)으로 맑음·구름·흐림 */
function skyOf(mj: number) {
  return mj >= 12 ? 'sun' : mj >= 6 ? 'part' : 'cloud';
}

function SkyIcon({ kind, size = 22 }: { kind: string; size?: number }) {
  const cloud = 'M7 17h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.5 1.5A3.3 3.3 0 0 0 7 17z';
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {kind !== 'cloud' ? <Circle cx={kind === 'sun' ? 12 : 9} cy={kind === 'sun' ? 12 : 9} r={kind === 'sun' ? 5 : 4} fill="#F2B544" /> : null}
      {kind === 'sun' ? <Path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" stroke="#F2B544" strokeWidth={1.8} strokeLinecap="round" /> : null}
      {kind !== 'sun' ? <Path d={cloud} fill={kind === 'cloud' ? '#A9B2AE' : '#D9DEDB'} stroke="#8E9894" strokeWidth={0.8} transform={kind === 'part' ? 'translate(2 2) scale(0.85)' : undefined} /> : null}
    </Svg>
  );
}

/** 내 온실 칸들에서 밤 최저 온도 */
function nightMin(my: MyWeek) {
  let m = Infinity;
  my.temp.forEach((t, i) => { if (t !== null && isNightSlot(i)) m = Math.min(m, t); });
  return Number.isFinite(m) ? m : null;
}

export function WeekBrief({ week, weekIndex, plan, sp, weather, my, solarAsos }: { week: WeekData; weekIndex: number; plan: FarmPlan; sp: Setpoints; weather: Weather; my: MyWeek; solarAsos?: boolean }) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  const ctl = controlsOf(plan);
  const money = ctl.heaterKind === 'oil' ? '등유 난방비' : '전기 난방비';

  // ① 7일 날씨 (농가 바깥 센서 기록)
  const days = Array.from({ length: 7 }, (_, d) => {
    const t = my.outside.slice(d * 24, d * 24 + 24);
    const s = my.solar.slice(d * 24, d * 24 + 24).reduce((a, b) => a + b, 0);
    const date = addDays(week.startDate, d);
    const dow = DAY[new Date(`${date}T00:00:00`).getDay()];
    return { date, dow, lo: Math.min(...t), hi: Math.max(...t), sky: skyOf(s) };
  });
  const allLo = Math.min(...days.map((d) => d.lo)), allHi = Math.max(...days.map((d) => d.hi));
  const span = Math.max(1, allHi - allLo);
  const target = sp.heatNight;
  const coldNights = target === null ? 0 : days.filter((d) => d.lo < target).length;

  // ② 이 설정이면 이번 주는
  // 난방기가 돈 칸(난방비 > 0) + 온도를 목표까지 올린 칸 (바깥이 목표보다 따뜻한 밤은 계산상 난방비 0원이어도 가동)
  const heatH = my.heatWon.filter((w, i) => w > 0 || ((my.temp[i] ?? 0) > (week.temp[i] ?? 99) + 0.01)).length / 2;
  const freeHeat = heatH > 0 && sumHeat(my) < 1;
  const ventH = my.vent.filter((v) => v > 0).length / 2;
  const nMin = nightMin(my);
  const opex = weekOpex(plan, sp, my);
  let dayMax = -Infinity;
  my.temp.forEach((t, i) => { if (t !== null && !isNightSlot(i)) dayMax = Math.max(dayMax, t); });

  // 난방 목표를 바꾸면 (같은 주를 다시 계산)
  const alts = ctl.heater
    ? SETPOINT_OPTIONS.heatNight.filter((v): v is number => v !== null).map((v) => {
      const w = v === target ? my : simulateWeek(week, weekIndex, plan, { ...sp, heatNight: v }, weather);
      return { v, cost: sumHeat(w), lo: nightMin(w) };
    })
    : [];

  return (
    <View style={{ backgroundColor: P.surface, borderWidth: 1, borderColor: P.border, borderRadius: 14, padding: 14, gap: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <T size={14} w="bold">이번 주 바깥 날씨</T>
        <T size={11} color={P.faint}>{solarAsos ? '기온 농가 센서 · 맑음·흐림 기상청 일사' : '기온·일사 농가 바깥 센서'}</T>
      </View>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {days.map((d) => {
          const cold = target !== null && d.lo < target;
          return (
            <View key={d.date} style={{ flex: 1, alignItems: 'center', gap: 3, paddingVertical: 6, borderRadius: 10, backgroundColor: cold ? 'rgba(59,143,208,0.12)' : P.surface2 }}>
              <T size={11} w="bold" color={d.dow === '일' ? P.bad : P.sub}>{`${d.dow} ${Number(d.date.slice(8, 10))}`}</T>
              <SkyIcon kind={d.sky} />
              <T size={12} w="bold">{`${Math.round(d.hi)}°`}</T>
              {/* 최저~최고 막대 */}
              <View style={{ width: 6, height: 44, borderRadius: 3, backgroundColor: P.border }}>
                <View style={{ position: 'absolute', left: 0, right: 0, borderRadius: 3, top: ((allHi - d.hi) / span) * 44, bottom: ((d.lo - allLo) / span) * 44, backgroundColor: cold ? COLD : '#E8A33A' }} />
              </View>
              <T size={12} w="bold" color={cold ? COLD : P.sub}>{`${Math.round(d.lo)}°`}</T>
            </View>
          );
        })}
      </View>
      <T size={12} color={P.sub}>
        {target === null || !ctl.heater
          ? `밤 최저 ${Math.round(allLo)}℃ · 낮 최고 ${Math.round(allHi)}℃ (난방기 없음)`
          : coldNights
            ? `밤 바깥이 난방 목표(${target}℃)보다 추운 날 ${coldNights}일 · 파란 날`
            : `이번 주는 밤 바깥도 난방 목표(${target}℃)보다 따뜻해요`}
      </T>

      <View style={{ height: 1, backgroundColor: P.border }} />

      <T size={14} w="bold">이 설정이면 이번 주는 (예상)</T>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {[
          ['난방기 가동', ctl.heater ? `${Math.round(heatH)}시간` : '난방기 없음', ctl.heater ? `${money} 약 ${won(sumHeat(my))}` : ''],
          ['천창 열림', `${Math.round(ventH)}시간`, `안이 ${sp.ventDay}℃ 넘으면`],
          ['온실 밤 최저', nMin === null ? '-' : `${nMin.toFixed(1)}℃`, nMin !== null && nMin <= 10 ? '저온 · 착과 나빠짐' : '내 온실 안'],
          ['온실 낮 최고', Number.isFinite(dayMax) ? `${dayMax.toFixed(1)}℃` : '-', dayMax > 30 ? '고온 주의' : '내 온실 안'],
        ].map(([k, v, s]) => (
          <View key={k} style={{ flex: 1, padding: 8, borderRadius: 10, backgroundColor: P.surface2, gap: 2 }}>
            <T size={11} color={P.sub}>{k}</T>
            <T size={15} w="bold">{v}</T>
            <T size={10.5} color={(k === '온실 밤 최저' && nMin !== null && nMin <= 10) || (k === '온실 낮 최고' && dayMax > 30) ? P.bad : P.faint}>{s}</T>
          </View>
        ))}
      </View>
      <View style={{ gap: 4, padding: 10, borderRadius: 10, backgroundColor: P.surface2 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <T size={13} w="bold">이번 주 운영비 (내는 돈)</T>
          <T size={15} w="bold">{`약 ${won(opex.total)}`}</T>
        </View>
        {opex.parts.map((p) => (
          <View key={p.key} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <T size={11.5} color={P.sub} style={{ flex: 1 }}>{`${p.label} · ${p.note}`}</T>
            <T size={11.5} w="bold">{won(p.won)}</T>
          </View>
        ))}
        <T size={10} color={P.faint} style={{ lineHeight: 14, marginTop: 2 }}>난방·전기·CO2는 이번 주 설정·날씨로 계산(장비 소비전력: 2025 ICT 기자재 단가집 · 농사용 전기 65.9원/kWh). 비료·자재·모종 등은 2024 소득조사 경영비 × 길잡이 표 1-4(2016) 비중의 주 몫. 방제비는 방제할 때 따로 나가요.</T>
      </View>
      {alts.length ? (
        <View style={{ gap: 4 }}>
          <T size={12} color={P.sub}>{`밤 난방 목표를 바꾸면 · 이번 주 ${money}(내는 돈)`}</T>
          {alts.map((a) => (
            <View key={a.v} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: a.v === target ? P.surface2 : 'transparent', borderWidth: a.v === target ? 1 : 0, borderColor: P.border2 }}>
              <T size={12} w={a.v === target ? 'bold' : 'medium'}>{`목표 ${a.v}℃${a.v === target ? ' (지금)' : ''}`}</T>
              <T size={12} w={a.v === target ? 'bold' : 'medium'} color={a.lo !== null && a.lo <= 10 ? P.bad : P.text}>{`난방비 약 ${won(a.cost)} · 온실 밤 최저 ${a.lo === null ? '-' : a.lo.toFixed(1)}℃`}</T>
            </View>
          ))}
        </View>
      ) : null}
      {freeHeat ? (
        <T size={11} color={P.faint} style={{ lineHeight: 15 }}>{`이번 주는 밤 바깥이 난방 목표보다 따뜻해서 난방기를 잠깐 켜도 빠져나가는 열이 거의 없어요 → 게임 계산상 ${money} 0원`}</T>
      ) : null}
    </View>
  );
}
