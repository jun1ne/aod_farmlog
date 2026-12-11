/** 테스트 화면 (담당: 최준원) — 설정값 그대로 한 작기를 끝까지 돌려 주차별 생육·병해충·이슈를 한눈에 봄 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { won } from '@/sim/farm-plan';
import { DEFAULT_SETPOINTS, findIssue, md, simulateWeek } from '@/sim/greenhouse';
import { newSeason, runWeek, seasonData, summarizeSeason, type WeekResult } from '@/sim/season';
import { useFarm } from '@/sim/store';

import { Button, Card, Header, P, Screen, SectionTitle, Segment, T, Tile } from './ui';

export default function LabScreen() {
  const f = useFarm();
  const [heat, setHeat] = useState<number | null>(DEFAULT_SETPOINTS.heatNight);
  const plan = f.plan;
  const run = useMemo(() => {
    const data = seasonData(plan);
    let core = newSeason(plan);
    const sp = { ...DEFAULT_SETPOINTS, heatNight: heat };
    const out: (WeekResult & { issue: string | null })[] = [];
    data.weeks.forEach((w, i) => {
      const my = simulateWeek(w, i, plan, sp, data.weather);
      const iss = findIssue(my);
      const r = runWeek(plan, core, i, my, sp, null);
      core = r.core;
      out.push({ ...r.result, issue: iss?.title ?? null });
    });
    return { out, sum: summarizeSeason(plan, core, out) };
  }, [plan, heat]);

  return (
    <Screen footer={<Button kind="ghost" label="처음으로" onPress={() => router.back()} />}>
      <Header step="테스트" title="한 작기 자동 실행" sub="대응 없이 설정값만으로 끝까지 돌린 결과" />
      <Card>
        <SectionTitle>밤 난방 설정</SectionTitle>
        <Segment value={heat} onChange={setHeat} options={[null, 10, 13, 15].map((v) => ({ value: v, label: v === null ? '끔' : `${v}℃` }))} />
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
          <Tile name="수확률" value={`${run.sum.harvestPct}%`} />
          <Tile name="난방비" value={won(run.sum.heatWon)} />
          <Tile name="예상 매출" value={won(run.sum.revenueWon)} />
        </View>
      </Card>
      <Card>
        {run.out.map((w) => (
          <View key={w.week} style={{ paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: P.border }}>
            <T size={12} w="bold">{`${w.week}주 ${md(w.startDate)} · ${w.stage} · 최저 ${w.minTemp.toFixed(1)}℃ · 활력 ${Math.round(w.vitality)}`}</T>
            <T size={11} color={P.sub}>{w.trusses.filter((t) => t.state !== '아직').map((t) => `${t.no}:${t.state}`).join(' ') || '화방 없음'}</T>
            <T size={11} color={w.outbreaks.length ? P.bad : P.mute}>
              {[w.issue && `이슈 ${w.issue}`, ...w.risks.map((r) => `${r.name} ${r.value}`), ...w.outbreaks.map((o) => `${o} 발생`), ...w.milestones].filter(Boolean).join(' · ')}
            </T>
          </View>
        ))}
      </Card>
    </Screen>
  );
}
