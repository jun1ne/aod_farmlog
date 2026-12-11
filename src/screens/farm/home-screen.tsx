/** 0 시작 화면 (담당: 최준원) */
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { CROPS, investmentOf, man, won } from '@/sim/farm-plan';
import { regionOf } from '@/sim/regions';
import { useFarm } from '@/sim/store';

import { GreenhouseArt } from './greenhouse-art';
import { Button, Card, P, Screen, T, Tile } from './ui';

export default function HomeScreen() {
  const f = useFarm();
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
            <Button label={f.finished ? '리포트 보기' : '이어서 운영하기'} onPress={() => router.push(f.finished ? '/report' : '/setup')} style={{ flex: 1.4 }} />
          </>
        ) : (
          <Button label="내 스마트팜 설계하기" onPress={() => router.push('/farm-design')} />
        )
      }>
      <View style={{ paddingHorizontal: 18, paddingTop: 14 }}>
        <T size={12} color={P.mute}>팜로그</T>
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
              <T size={15} w="bold">내 첫 스마트팜</T>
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
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 14 }}>
        <Pressable onPress={() => router.push('/lab')} style={{ padding: 8 }}>
          <T size={11.5} color={P.dim}>테스트 화면</T>
        </Pressable>
        <Pressable onPress={() => router.push('/classic')} style={{ padding: 8 }}>
          <T size={11.5} color={P.dim}>이전 게임 화면</T>
        </Pressable>
      </View>
    </Screen>
  );
}
