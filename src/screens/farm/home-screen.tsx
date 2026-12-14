/** 0 시작 화면 (담당: 최준원) */
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { CROPS, DEFAULT_PLAN, investmentOf, man, won, type FarmPlan } from '@/sim/farm-plan';
import { DEFAULT_SETPOINTS, simulateWeek } from '@/sim/greenhouse';
import { regionOf } from '@/sim/regions';
import { newSeason, runWeek, seasonData, type WeekResult } from '@/sim/season';
import { useFarm } from '@/sim/store';

import { GreenhouseArt } from './greenhouse-art';
import { Button, Card, P, Screen, T, Tile } from './ui';

/** 개발 모드 미리보기용 "진행 중" 예시: 기본 설계를 기본 설정값으로 4주 실제로 돌린 결과 (만든 숫자 아님) */
const DEMO_WEEKS = 4;
function demoFarm(): { plan: FarmPlan; results: WeekResult[]; weekIndex: number; totalWeeks: number } {
  const plan = DEFAULT_PLAN;
  const data = seasonData(plan);
  let core = newSeason(plan);
  const results: WeekResult[] = [];
  for (let i = 0; i < DEMO_WEEKS; i++) {
    const r = runWeek(plan, core, i, simulateWeek(data.weeks[i], i, plan, DEFAULT_SETPOINTS, data.weather), DEFAULT_SETPOINTS, null);
    core = r.core;
    results.push(r.result);
  }
  return { plan, results, weekIndex: DEMO_WEEKS, totalWeeks: data.weeks.length };
}

type Preview = 'real' | 'empty' | 'playing';

export default function HomeScreen() {
  const real = useFarm();
  // 개발 모드에서만: 화면 시안처럼 "스마트팜 없음 / 진행 중" 두 모습을 저장 데이터와 상관없이 바꿔 봄
  const [preview, setPreview] = useState<Preview>('real');
  const demo = useMemo(() => (preview === 'playing' && !real.started ? demoFarm() : null), [preview, real.started]);
  const f =
    preview === 'empty'
      ? { ...real, started: false }
      : demo
        ? { ...real, started: true, finished: false, plan: demo.plan, results: demo.results, weekIndex: demo.weekIndex, totalWeeks: demo.totalWeeks }
        : real;
  const isDemo = !!demo;
  const [hour, setHour] = useState(15);
  useEffect(() => {
    const id = setInterval(() => setHour((h) => (h + 0.1) % 24), 150);
    return () => clearInterval(id);
  }, []);
  const inv = investmentOf(f.plan);
  const last = f.results.at(-1);
  const heat = f.results.reduce((s, w) => s + w.heatWon, 0);

  return (
    <Screen
      footer={
        f.started ? (
          <>
            <Button kind="ghost" label="새로 설계하기" onPress={() => router.push('/farm-design')} />
            {isDemo ? (
              <Button label="이 예시로 시작" onPress={() => { real.startFarm(DEFAULT_PLAN); setPreview('real'); router.push('/setup'); }} style={{ flex: 1.4 }} />
            ) : (
              <Button label={f.finished ? '리포트 보기' : '이어서 운영하기'} onPress={() => router.push(f.finished ? '/report' : '/setup')} style={{ flex: 1.4 }} />
            )}
          </>
        ) : (
          <Button label="내 스마트팜 설계하기" onPress={() => router.push('/farm-design')} />
        )
      }>
      <View style={{ paddingHorizontal: 18, paddingTop: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T size={12} color={P.mute}>팜로그</T>
          {__DEV__ ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setPreview(preview === 'real' ? (real.started ? 'empty' : 'playing') : preview === 'empty' ? 'playing' : 'real')}
              style={{ borderWidth: 1, borderStyle: 'dashed', borderColor: '#3A5A3F', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
              <T size={11} color={P.mute}>{`개발용 · ${preview === 'real' ? '실제 저장' : preview === 'empty' ? '스마트팜 없음' : isDemo ? '진행 중 예시' : '진행 중'}`}</T>
            </Pressable>
          ) : null}
        </View>
        <T size={26} w="bold">짓기 전에 먼저{'\n'}지어 보는 스마트팜</T>
        <T size={12.5} color={P.sub} style={{ marginTop: 4 }}>
          지역·작물·시설을 골라 처음 드는 돈과 회수 기간을 미리 판단해 봐요.
        </T>
      </View>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <GreenhouseArt
          height={200}
          k={46}
          state={{
            hour,
            heatOn: f.started && (hour < 7 || hour >= 18),
            vent: hour >= 10 && hour < 16 ? 0.6 : 0,
            watering: hour >= 8 && hour < 12,
            curtain: f.started && (hour < 7 || hour >= 18),
            prog: f.started ? Math.min(1, 0.3 + (0.7 * f.weekIndex) / 8) : 0,
            trusses: last?.trusses ?? [],
          }}
        />
        <View style={{ padding: 12 }}>
          {f.started ? (
            <>
              <T size={15} w="bold">{isDemo ? '내 첫 스마트팜 (예시)' : '내 첫 스마트팜'}</T>
              <T size={12} color={P.mute}>
                {regionOf(f.plan.region).name} · {CROPS[f.plan.crop].name} · {f.plan.mode === 'rent' ? '임대' : `${f.plan.area.toLocaleString()}㎡`}
              </T>
              <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
                <Tile name="진행" value={f.finished ? '작기 끝' : `${f.weekIndex + 1}주차 / ${f.totalWeeks}`} />
                <Tile name="지금까지 난방비" value={won(heat)} />
                <Tile name={f.plan.mode === 'rent' ? '연 임대료' : '처음 투자'} value={f.plan.mode === 'rent' ? `${inv.rentYear}만 원` : man(inv.total)} />
              </View>
            </>
          ) : (
            <>
              <T size={15} w="bold">아직 지은 스마트팜이 없어요</T>
              <T size={12} color={P.mute}>설계를 마치면 그 지역 날씨와 실제 재배 기록으로 한 주씩 운영해 볼 수 있어요.</T>
            </>
          )}
        </View>
      </Card>
    </Screen>
  );
}
