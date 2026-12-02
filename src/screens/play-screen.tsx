import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { Colors, FarmColors, Spacing } from '@/constants/theme';
import {
  ACTION_CARDS,
  adjustTemps,
  CARD_ORDER,
  cardsCoveredBy,
  getAdvice,
  growthStage,
  pestAdvice,
  pestDamageSummary,
  pestMood,
  riskyPests,
  type CardId,
  type MentorMood,
  type RiskId,
  type WeekData,
} from '@/engine';

import { useGame } from './game-store';
import { EventIcon } from './parts/farm-art';
import { GameLayout } from './parts/game-layout';
import { TomatoPlant, type PlantSymptom } from './parts/plant-art';
import { TempChart } from './parts/temp-chart';
import {
  ActionTile,
  Bar,
  GameButton,
  HomeButton,
  LaborDots,
  MentorBubble,
  MeterRow,
  Panel,
  SensorTile,
  sharedStyles,
} from './parts/widgets';

const GREENHOUSE_LABEL = { multi: '연동온실', single: '단동온실' } as const;

function avg(values: (number | null)[]) {
  const nums = values.filter((v): v is number => v !== null);
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
}

function max(values: (number | null)[]) {
  const nums = values.filter((v): v is number => v !== null);
  return nums.length ? Math.max(...nums) : null;
}

/** 이번 주 센서 요약 (온도는 한낮 최고, 나머지는 평균) */
function snapshot(week: WeekData) {
  const tMax = max(week.temp);
  const hum = avg(week.humidity);
  const co2 = avg(week.co2);
  const lightMax = max(week.light);
  return {
    temp: tMax === null ? '—' : `${Math.round(tMax)}°C`,
    tempNote: tMax === null ? '기록 없음' : tMax >= 30 ? '높음 · 적정 25~27' : tMax <= 15 ? '낮음 · 적정 25~27' : '적정 25~27',
    humidity: hum === null ? '—' : `${Math.round(hum)}%`,
    humidityNote: hum === null ? '기록 없음' : hum >= 85 ? '높음' : '양호',
    co2: co2 === null ? '—' : `${Math.round(co2)}`,
    light: lightMax === null ? '—' : lightMax >= 45_000 ? '강함' : lightMax >= 25_000 ? '보통' : '약함',
  };
}

/** ② 플레이 화면: 이번 주 온실 상태 보고 할 일 카드 고르기 */
export default function PlayScreen() {
  const router = useRouter();
  const { settings, state, weeks, currentWeek, eventChoice, laborLeft, playWeek, devFinish } = useGame();
  // 고른 카드는 "주차 + 위기 선택"마다 새로 시작 (위기 선택에 노동력을 쓰면 다시 고르게 함)
  const pickKey = `${currentWeek?.week ?? 0}-${eventChoice?.id ?? ''}`;
  const [picked, setPicked] = useState<{ key: string; cards: CardId[] }>({ key: '', cards: [] });
  const chosen = picked.key === pickKey ? picked.cards : [];
  const setChosen = (update: (prev: CardId[]) => CardId[]) => setPicked({ key: pickKey, cards: update(chosen) });

  if (!currentWeek) {
    return (
      <GameLayout footer={<GameButton label="결과 보기" onPress={() => router.replace('/result')} />}>
        <HomeButton />
        <AppText variant="title">수확 끝!</AppText>
      </GameLayout>
    );
  }

  const usedLabor = chosen.reduce((sum, id) => sum + ACTION_CARDS[id].labor, 0);
  // 병해충: 위험한 것 2개 + 쌓인 피해 (잎 피해·감염된 포기)
  const pestLine = (() => {
    if (!state.pest) return '';
    const parts = riskyPests(state.pest).map((p) => `${p.level === 'danger' ? '위험' : '주의'} ${p.name}`);
    const dmg = pestDamageSummary(state.pest);
    if (dmg.leafPct >= 1) parts.push(`잎 피해 ${Math.round(dmg.leafPct)}%`);
    if (dmg.plantPct >= 1) parts.push(`병든 포기 ${Math.round(dmg.plantPct)}%`);
    return parts.join(' · ');
  })();
  // 작물 그림: 잎 피해 + 주의 이상인 병해충 증상(점수 높은 순)
  const pestDmg = state.pest ? pestDamageSummary(state.pest) : null;
  const plantSymptoms: PlantSymptom[] = state.pest
    ? (Object.entries(state.pest.risk) as [RiskId, number][])
        .filter(([, r]) => r >= 40)
        .sort((x, y) => y[1] - x[1])
        .map(([id, r]) => ({ id, danger: r >= 70 }))
    : [];
  // 박 농부: 병해충이 주의 이상이면 병해충 조언(이유 + 도움 되는 카드), 아니면 이번 주 날씨 조언
  const pestSay = state.pest ? pestAdvice(state.pest) : null;
  const mentorText = pestSay ?? getAdvice(currentWeek);
  // 표정: 병해충이면 그 단계, 날씨 조언이면 "온도가 알맞아요"일 때만 편안 (getAdvice 문구 기준, 박서우 파일)
  const mentorMood: MentorMood =
    pestSay && state.pest ? pestMood(state.pest) : mentorText.startsWith('온도가 알맞아요') ? 'calm' : 'worried';
  const remaining = laborLeft - usedLabor;
  const needsEvent = !!currentWeek.event && !eventChoice;
  // 이번 주에 쓸 수 있는 돈 = 남은 예산 − 위기 대응 비용 − 이미 고른 카드 비용
  const budgetLeft = state.budget - (eventChoice?.cost ?? 0) - chosen.reduce((sum, id) => sum + ACTION_CARDS[id].cost, 0);
  // 위기 선택에 이미 들어 있는 카드는 고를 필요가 없음 (같은 효과는 한 번만 적용)
  const covered = cardsCoveredBy(eventChoice);
  const canAfford = (id: CardId) => !covered.includes(id) && remaining >= ACTION_CARDS[id].labor && budgetLeft >= ACTION_CARDS[id].cost;
  const shortOfMoney = !needsEvent && CARD_ORDER.some((id) => !chosen.includes(id) && remaining >= ACTION_CARDS[id].labor && budgetLeft < ACTION_CARDS[id].cost);
  const isLastWeek = currentWeek.week === weeks.length;
  const snap = snapshot(currentWeek);
  const [y, m] = currentWeek.startDate.split('-');

  const toggle = (id: CardId) =>
    setChosen((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : canAfford(id) ? [...prev, id] : prev,
    );

  const next = () => {
    playWeek(chosen);
    if (isLastWeek) router.replace('/result');
  };

  return (
    <GameLayout
      footer={<GameButton label={isLastWeek ? '수확하기' : '다음 주로'} onPress={next} disabled={needsEvent} />}>
      <View style={sharedStyles.between}>
        <HomeButton />
        {/* ⚠ 개발용: 남은 주를 한 번에 넘겨 결과 화면 확인. 배포 빌드(__DEV__ false)에서는 안 보임 — 나중에 지움 */}
        {__DEV__ ? (
          <Pressable
            accessibilityRole="button"
            style={styles.devSkip}
            onPress={() => {
              devFinish();
              router.replace('/result');
            }}>
            <AppText weight="bold" style={{ fontSize: 13, color: Colors.parentDark }}>
              ⏩ 개발용: 바로 결과
            </AppText>
          </Pressable>
        ) : null}
      </View>
      {/* 머리: 주차·예산·노동력 */}
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <AppText style={styles.week}>
            {currentWeek.week}주 차 / {weeks.length}주
          </AppText>
          <AppText variant="body" style={{ color: Colors.textMuted }}>
            토마토 · {GREENHOUSE_LABEL[settings.greenhouse]} · {y}년 {Number(m)}월
          </AppText>
        </View>
        <View style={styles.headRight}>
          <AppText weight="bold" style={{ color: Colors.text, fontSize: 15 }}>
            예산 {budgetLeft.toLocaleString()}원
          </AppText>
          <View style={styles.laborRow}>
            <AppText variant="caption">할 일</AppText>
            <LaborDots left={remaining} total={laborLeft} />
          </View>
        </View>
      </View>
      <Bar ratio={(currentWeek.week - 1) / weeks.length} color={FarmColors.growth} />

      {/* 온실 안 지금 */}
      <Panel>
        <View style={sharedStyles.between}>
          <AppText weight="bold" style={{ fontSize: 17, color: Colors.text }}>
            온실 안 지금
          </AppText>
          <View style={styles.liveBadge}>
            <AppText variant="caption" style={{ color: FarmColors.humid }}>
              실측 데이터 재생 중
            </AppText>
          </View>
        </View>
        <View style={sharedStyles.row}>
          <SensorTile label="온도" value={snap.temp} note={snap.tempNote} color={FarmColors.temp} background={FarmColors.tempSoft} />
          <SensorTile label="습도" value={snap.humidity} note={snap.humidityNote} color={FarmColors.humid} background={FarmColors.humidSoft} />
          <SensorTile label="CO₂" value={snap.co2} note="ppm" color={FarmColors.co2} background={FarmColors.co2Soft} />
          <SensorTile label="광량" value={snap.light} note="한낮" color={FarmColors.light} background={FarmColors.lightSoft} />
        </View>
        <View style={styles.chartBox}>
          <TempChart
            height={96}
            lines={[
              { values: currentWeek.temp, color: FarmColors.temp },
              ...(chosen.length || eventChoice
                ? [{ values: adjustTemps(currentWeek.temp, chosen, eventChoice), color: FarmColors.growth, dashed: true, width: 2 }]
                : []),
            ]}
            thresholds={[{ value: 30, color: Colors.parent, label: '30°C' }]}
          />
          <View style={styles.legend}>
            <View style={[styles.legendLine, { backgroundColor: FarmColors.temp }]} />
            <AppText variant="tiny">기본 온실</AppText>
            <View style={[styles.legendLine, { backgroundColor: FarmColors.growth }]} />
            <AppText variant="tiny">내 온실</AppText>
          </View>
        </View>
      </Panel>

      {/* 내 토마토 */}
      <View style={sharedStyles.row}>
        <View style={styles.plantBox}>
          <TomatoPlant
            size={96}
            progress={(currentWeek.week - 1) / weeks.length}
            vitality={state.vitality}
            leafPct={pestDmg?.leafPct ?? 0}
            symptoms={plantSymptoms}
          />
        </View>
        <Panel style={{ flex: 1 }}>
          <AppText weight="bold" style={{ fontSize: 17, color: Colors.text }}>
            내 토마토 · {growthStage(currentWeek.week)}
          </AppText>
          <MeterRow label="활력" value={`${Math.round(state.vitality)}`} ratio={state.vitality / 100} color={FarmColors.growth} />
          <MeterRow
            label="수분"
            value={state.water > 80 ? '많음' : state.water < 30 ? '부족' : '보통'}
            ratio={state.water / 100}
            color={FarmColors.water}
          />
          <MeterRow
            label="병해 위험"
            value={state.diseaseRisk >= 70 ? '높음' : state.diseaseRisk >= 40 ? '조금' : '낮음'}
            ratio={state.diseaseRisk / 100}
            color={FarmColors.disease}
          />
          {pestLine ? (
            <AppText variant="caption" style={{ color: Colors.dangerDark }}>
              {pestLine}
            </AppText>
          ) : null}
        </Panel>
      </View>

      <MentorBubble text={mentorText} mood={mentorMood} />

      {/* 위기 이벤트 */}
      {currentWeek.event ? (
        eventChoice ? (
          <View style={styles.eventDone}>
            <AppText variant="caption" style={{ color: FarmColors.goodText }}>
              위기 대응 · {currentWeek.event.title}
            </AppText>
            <AppText weight="bold" style={{ color: FarmColors.goodText }}>
              {eventChoice.label} (노동력 {eventChoice.labor} · {eventChoice.cost.toLocaleString()}원)
            </AppText>
          </View>
        ) : (
          <Pressable style={styles.eventAlert} onPress={() => router.push('/event')} accessibilityRole="button">
            <EventIcon kind={currentWeek.event.kind} color={Colors.onPrimary} size={32} />
            <View style={{ flex: 1 }}>
              <AppText variant="caption" style={{ color: Colors.onPrimary }}>
                실제 기록 · 위기 발생
              </AppText>
              <AppText weight="bold" style={{ color: Colors.onPrimary, fontSize: 17 }}>
                {currentWeek.event.title} — 대응하기
              </AppText>
            </View>
            <AppText weight="bold" style={{ color: Colors.onPrimary, fontSize: 20 }}>
              ›
            </AppText>
          </Pressable>
        )
      ) : null}

      {/* 할 일 고르기 */}
      <View style={{ gap: Spacing.md }}>
        <View style={sharedStyles.between}>
          <AppText weight="bold" style={{ fontSize: 17, color: Colors.text }}>
            이번 주 할 일 고르기
          </AppText>
          <AppText variant="caption">
            카드 {laborLeft - remaining}/{laborLeft}장{currentWeek.event ? ' (위기 주 +1장)' : ''}
          </AppText>
        </View>
        <View style={styles.grid}>
          {CARD_ORDER.map((id) => (
            <ActionTile
              key={id}
              label={ACTION_CARDS[id].label}
              hint={ACTION_CARDS[id].hint}
              selected={chosen.includes(id)}
              disabled={needsEvent || (!chosen.includes(id) && !canAfford(id))}
              onPress={() => toggle(id)}
            />
          ))}
        </View>
        {needsEvent ? <AppText variant="caption">위기에 먼저 대응해야 할 일을 고를 수 있어요.</AppText> : null}
        {covered.length ? (
          <AppText variant="caption">위기 대응에 이미 들어 있는 카드({covered.map((id) => ACTION_CARDS[id].label).join(', ')})는 고르지 않아도 돼요.</AppText>
        ) : null}
        {shortOfMoney ? (
          <AppText variant="caption" style={{ color: Colors.dangerDark }}>
            예산이 모자라 고를 수 없는 카드가 있어요.
          </AppText>
        ) : null}
      </View>
    </GameLayout>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
  week: { fontSize: 30, lineHeight: 40, color: Colors.primaryDark },
  headRight: { alignItems: 'flex-end', gap: Spacing.sm, paddingTop: Spacing.xs },
  laborRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  liveBadge: {
    backgroundColor: FarmColors.humidSoft,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: 999,
  },
  chartBox: { backgroundColor: '#FBF8F1', borderRadius: 12, padding: Spacing.sm, gap: Spacing.xs },
  legend: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, justifyContent: 'center' },
  legendLine: { width: 14, height: 3, borderRadius: 2, marginLeft: Spacing.sm },
  plantBox: {
    width: 120,
    borderRadius: 20,
    backgroundColor: '#DDEBD3',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: Spacing.sm,
  },
  eventAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: 16,
    backgroundColor: Colors.danger,
  },
  eventDone: { padding: Spacing.lg, borderRadius: 16, backgroundColor: FarmColors.goodSoft, gap: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },
  devSkip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: 999,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: Colors.parent,
    backgroundColor: Colors.parentSoft,
  },
});
