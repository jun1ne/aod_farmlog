import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { Colors, FarmColors, Spacing } from '@/constants/theme';
import {
  ACTION_CARDS,
  adjustEnvironment,
  CARD_ORDER,
  cardsCoveredBy,
  computeCalendar,
  getAdvice,
  growthStageOfWeek,
  pestAdvice,
  pestDamageSummary,
  pestMood,
  resolveEffects,
  riskyPests,
  type CardId,
  type EffectId,
  type MentorMood,
  type RiskId,
  type WeekData,
  type WeekEnvironment,
} from '@/engine';

import { BASE_PER_CROP, CARD_EQUIPMENT, cardCost, choiceCost, runningCost, weekMoney, won } from '@/engine/budget';

import { useGame } from './game-store';
import { EventIcon } from './parts/farm-art';
import { GameLayout } from './parts/game-layout';
import { GreenhouseScene } from './parts/greenhouse-scene';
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

function min(values: (number | null)[]) {
  const nums = values.filter((v): v is number => v !== null);
  return nums.length ? Math.min(...nums) : null;
}

/** 30분 칸 1개 = 1800초 */
const SLOT_SECONDS = 1800;

/**
 * 하루 평균 빛 양(DLI, mol/m²/일). 광량 단위는 μmol/m²/s(파주 schema.json, lux 아님)
 * 전에는 lux 기준(45,000·25,000)으로 나눠 늘 "약함"이었음 (합치기 분석 화면 문제)
 */
function dailyLight(light: (number | null)[]) {
  const seen = light.filter((v): v is number => v !== null);
  if (!seen.length) return null;
  const mol = seen.reduce((a, b) => a + (b * SLOT_SECONDS) / 1_000_000, 0);
  return mol / (seen.length / 48);
}

/**
 * 빛 단계 [GAME]: 파주 2025 작기 주 평균 DLI가 0.3~5.4라 그 범위 안에서 나눔
 * (생육 로직은 하루 1 미만을 빛 부족한 날로 봄 — growth.ts lowLightDli)
 */
function lightLevel(dli: number) {
  return dli < 1.5 ? '약함' : dli < 3.5 ? '보통' : '강함';
}

const DAY_FROM = 6;
const DAY_TO = 18;
const isDaySlot = (i: number) => {
  const h = (i % 48) / 2;
  return h >= DAY_FROM && h < DAY_TO;
};

/**
 * 이번 주 센서 요약: 실측(기본 온실)과 내 선택을 더한 값(내 온실)
 * 온도는 낮 최고, 밤 장면(추위·보온 커튼)일 때는 밤 최저. 습도는 평균, 광량은 하루 빛 양
 */
function snapshot(week: WeekData, mine: WeekEnvironment, nightView: boolean) {
  const pickTemp = (t: (number | null)[]) =>
    nightView ? min(t.filter((_, i) => !isDaySlot(i))) : max(t.filter((_, i) => isDaySlot(i)));
  const t0 = pickTemp(week.temp);
  const t1 = pickTemp(mine.temp);
  const h0 = avg(week.humidity);
  const h1 = avg(mine.humidity);
  const co2 = avg(week.co2);
  const l0 = dailyLight(week.light);
  const l1 = dailyLight(mine.light);
  const fmtT = (v: number) => `${Math.round(v * 10) / 10}°C`;
  const tempJudge = (v: number) => (nightView ? (v < 10 ? '낮음 · 적정 15~17' : '밤 적정 15~17') : v >= 30 ? '높음 · 적정 25~27' : '적정 25~27');
  return {
    tempLabel: nightView ? '밤 온도' : '온도',
    temp: t0 === null ? '—' : fmtT(t0),
    tempNote:
      t0 === null ? '기록 없음' : t1 !== null && Math.abs(t1 - t0) >= 0.5 ? `내 온실 ${fmtT(t1)}` : tempJudge(t0),
    humidity: h0 === null ? '—' : `${Math.round(h0)}%`,
    humidityNote:
      h0 === null ? '기록 없음' : h1 !== null && Math.abs(h1 - h0) >= 1 ? `내 온실 ${Math.round(h1)}%` : h0 >= 85 ? '높음' : '양호',
    co2: co2 === null ? '—' : `${Math.round(co2)}`,
    light: l0 === null ? '—' : lightLevel(l0),
    lightNote:
      l0 === null ? '기록 없음' : l1 !== null && lightLevel(l1) !== lightLevel(l0) ? `내 온실 ${lightLevel(l1)}` : `하루 ${l0.toFixed(1)} mol`,
  };
}

type ViewTab = 'scene' | 'temp' | 'humid';
const TABS: { id: ViewTab; label: string }[] = [
  { id: 'scene', label: '온실 장면' },
  { id: 'temp', label: '온도 그래프' },
  { id: 'humid', label: '습도 그래프' },
];

/** 밤에 쓰는 것(보온 커튼·난방)만 골랐는지 — 장면·온도 칸을 밤 기준으로 */
function nightOnly(fx: ReadonlySet<EffectId>) {
  const night = fx.has('curtain') || fx.has('heater');
  const day = ['vent', 'ventMax', 'shade', 'fog', 'lighting', 'cleanFilm'].some((e) => fx.has(e as EffectId));
  return night && !day;
}

/** ② 플레이 화면: 이번 주 온실 상태 보고 할 일 카드 고르기 */
export default function PlayScreen() {
  const router = useRouter();
  const { settings, state, weeks, currentWeek, eventChoice, laborLeft, weekMoneyCtx, playWeek, devFinish } = useGame();
  // 고른 카드는 "주차 + 위기 선택"마다 새로 시작 (위기 선택에 노동력을 쓰면 다시 고르게 함)
  const pickKey = `${currentWeek?.week ?? 0}-${eventChoice?.id ?? ''}`;
  const [picked, setPicked] = useState<{ key: string; cards: CardId[] }>({ key: '', cards: [] });
  const [tab, setTab] = useState<ViewTab>('scene');
  // 생육 달력 (생육 단계 이름용) — 판 설정이 바뀔 때만 다시 계산
  const calendar = useMemo(() => (weeks.length ? computeCalendar(weeks, settings) : null), [weeks, settings]);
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

  // 이미 설치한 설비(보온 커튼·차광막·보광등)는 "내 설비"에서 켜고 끄기만 함 — 카드 칸을 쓰지 않음
  const installed = state.installed ?? [];
  const isMyEquipment = (id: CardId) => {
    const eq = CARD_EQUIPMENT[id];
    return !!eq && installed.includes(eq);
  };
  const usedLabor = chosen.filter((id) => !isMyEquipment(id)).reduce((sum, id) => sum + ACTION_CARDS[id].labor, 0);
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
  // 이번 주 장부 미리 보기 (budget.ts weekMoney — "다음 주로"를 누르면 이 값 그대로 빠짐): 카드·위기 대응·기본 경영비, 수확하는 주면 매출
  const spentWith = (cards: CardId[]) =>
    weekMoneyCtx ? weekMoney(installed, currentWeek, cards, eventChoice, weekMoneyCtx).spent : 0;
  const thisWeek = weekMoneyCtx ? weekMoney(installed, currentWeek, chosen, eventChoice, weekMoneyCtx) : null;
  const spent = thisWeek?.spent ?? 0;
  const income = thisWeek?.income ?? 0;
  const budgetLeft = state.budget - spent;
  /** 이 카드를 더 고르면 늘어나는 돈 (설비는 설치 전이면 설치 몫 포함) */
  const extraCost = (id: CardId) => spentWith([...chosen, id]) - spent;
  // 위기 선택에 이미 들어 있는 카드는 고를 필요가 없음 (같은 효과는 한 번만 적용)
  const covered = cardsCoveredBy(eventChoice);
  const enoughMoney = (id: CardId) => extraCost(id) === 0 || budgetLeft >= extraCost(id);
  const hasSlot = (id: CardId) => isMyEquipment(id) || remaining >= ACTION_CARDS[id].labor;
  const canAfford = (id: CardId) => !covered.includes(id) && hasSlot(id) && enoughMoney(id);
  // 예산이 모자라 막힌 카드 (칸은 남았는데 돈이 모자란 것만)
  const shortOfMoney = needsEvent
    ? []
    : CARD_ORDER.filter((id) => !chosen.includes(id) && !covered.includes(id) && hasSlot(id) && !enoughMoney(id));
  /** 카드 금액 글: 설치 전 설비는 "설치 …", 일손 카드는 0원 */
  const costLabel = (id: CardId) => {
    const eq = CARD_EQUIPMENT[id];
    if (eq && !installed.includes(eq)) return `처음 설치 ${won(cardCost(id, installed))}`;
    if (eq) return runningCost(eq) ? `켜면 ${won(runningCost(eq))}` : '켜도 0원';
    const c = cardCost(id, installed);
    return c ? won(c) : '0원 · 일손';
  };
  const gridCards = CARD_ORDER.filter((id) => !isMyEquipment(id));
  const myEquipmentCards = CARD_ORDER.filter(isMyEquipment);
  const isLastWeek = currentWeek.week === weeks.length;
  // 내 온실 = 실측 + 고른 카드 + 위기 선택 (생육·병해충 계산과 같은 값, actions.ts)
  const mine = adjustEnvironment(currentWeek, chosen, eventChoice);
  const effects = resolveEffects(chosen, eventChoice);
  const changed = chosen.length > 0 || !!eventChoice;
  const nightView = currentWeek.event?.kind === 'cold' || nightOnly(effects);
  const snap = snapshot(currentWeek, mine, nightView);
  const stageName = calendar ? growthStageOfWeek(calendar, currentWeek.week) : '';
  const plantProgress = (currentWeek.week - 1) / weeks.length;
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
          <AppText weight="bold" style={{ color: budgetLeft < 0 ? Colors.dangerDark : Colors.text, fontSize: 15 }}>
            예산 {won(budgetLeft)}
          </AppText>
          <AppText variant="caption">
            이번 주 −{won(spent)}
            {income ? ` · 수확 +${won(income)}` : ''}
          </AppText>
          <View style={styles.laborRow}>
            <AppText variant="caption">할 일</AppText>
            <LaborDots left={remaining} total={laborLeft} />
          </View>
        </View>
      </View>
      <Bar ratio={(currentWeek.week - 1) / weeks.length} color={FarmColors.growth} />

      {/* 온실 안 지금: 센서 4칸 + 탭(온실 장면 / 온도 그래프 / 습도 그래프) — 12-07 구성안 B안 */}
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
          <SensorTile
            label={snap.tempLabel}
            value={snap.temp}
            note={snap.tempNote}
            color={FarmColors.temp}
            background={FarmColors.tempSoft}
          />
          <SensorTile label="습도" value={snap.humidity} note={snap.humidityNote} color={FarmColors.humid} background={FarmColors.humidSoft} />
          <SensorTile label="CO₂" value={snap.co2} note="ppm" color={FarmColors.co2} background={FarmColors.co2Soft} />
          <SensorTile label="광량" value={snap.light} note={snap.lightNote} color={FarmColors.light} background={FarmColors.lightSoft} />
        </View>
        <View style={styles.tabs} accessibilityRole="tablist">
          {TABS.map((t) => (
            <Pressable
              key={t.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === t.id }}
              onPress={() => setTab(t.id)}
              style={[styles.tab, tab === t.id && styles.tabOn]}>
              <AppText weight={tab === t.id ? 'bold' : undefined} style={{ fontSize: 14, color: tab === t.id ? Colors.onPrimary : Colors.textMuted }}>
                {t.label}
              </AppText>
            </Pressable>
          ))}
        </View>
        {tab === 'scene' ? (
          <GreenhouseScene
            weather={currentWeek.event?.kind ?? 'normal'}
            effects={effects}
            cards={chosen}
            renderPlant={(h) => (
              <TomatoPlant
                size={h / 1.4}
                progress={plantProgress}
                vitality={state.vitality}
                leafPct={pestDmg?.leafPct ?? 0}
                symptoms={plantSymptoms}
              />
            )}
          />
        ) : (
          <View style={styles.chartBox}>
            <TempChart
              height={120}
              lines={
                tab === 'temp'
                  ? [
                      { values: currentWeek.temp, color: FarmColors.temp },
                      ...(changed ? [{ values: mine.temp, color: FarmColors.growth, dashed: true, width: 2 }] : []),
                    ]
                  : [
                      { values: currentWeek.humidity, color: FarmColors.humid },
                      ...(changed ? [{ values: mine.humidity, color: FarmColors.growth, dashed: true, width: 2 }] : []),
                    ]
              }
              thresholds={
                tab === 'temp'
                  ? [
                      { value: 30, color: Colors.parent, label: '30°C' },
                      ...(nightView ? [{ value: 10, color: FarmColors.causeCold, label: '10°C' }] : []),
                    ]
                  : [{ value: 90, color: FarmColors.humid, label: '90% 잎 젖음' }]
              }
              xLabels={['1일', '2일', '3일', '4일', '5일', '6일', '7일']}
            />
            <View style={styles.legend}>
              <View style={[styles.legendLine, { backgroundColor: tab === 'temp' ? FarmColors.temp : FarmColors.humid }]} />
              <AppText variant="tiny">실측</AppText>
              <View style={[styles.legendLine, { backgroundColor: FarmColors.growth }]} />
              <AppText variant="tiny">내 온실{changed ? '' : ' (카드를 고르면 보여요)'}</AppText>
            </View>
          </View>
        )}
      </Panel>

      {/* 내 토마토: 막대 셋을 가로로 */}
      <Panel>
        <AppText weight="bold" style={{ fontSize: 17, color: Colors.text }}>
          내 토마토{stageName ? ` · ${stageName}` : ''}
        </AppText>
        <View style={sharedStyles.row}>
          <View style={styles.meter}>
            <MeterRow label="활력" value={`${Math.round(state.vitality)}`} ratio={state.vitality / 100} color={FarmColors.growth} />
          </View>
          <View style={styles.meter}>
            <MeterRow
              label="수분"
              value={state.water > 80 ? '많음' : state.water < 30 ? '부족' : '보통'}
              ratio={state.water / 100}
              color={FarmColors.water}
            />
          </View>
          <View style={styles.meter}>
            <MeterRow
              label="병해 위험"
              value={state.diseaseRisk >= 70 ? '높음' : state.diseaseRisk >= 40 ? '조금' : '낮음'}
              ratio={state.diseaseRisk / 100}
              color={FarmColors.disease}
            />
          </View>
        </View>
        {pestLine ? (
          <AppText variant="caption" style={{ color: Colors.dangerDark }}>
            {pestLine}
          </AppText>
        ) : null}
      </Panel>

      <MentorBubble text={mentorText} mood={mentorMood} />

      {/* 위기 이벤트 */}
      {currentWeek.event ? (
        eventChoice ? (
          <View style={styles.eventDone}>
            <AppText variant="caption" style={{ color: FarmColors.goodText }}>
              위기 대응 · {currentWeek.event.title}
            </AppText>
            <AppText weight="bold" style={{ color: FarmColors.goodText }}>
              {eventChoice.label} ({won(choiceCost(eventChoice, currentWeek, installed, chosen.includes('curtain')))})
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
            카드 {laborLeft - remaining}/{laborLeft}장{currentWeek.event ? ' + 위기 대응 1장' : ''}
          </AppText>
        </View>
        <View style={styles.grid}>
          {gridCards.map((id) => (
            <ActionTile
              key={id}
              label={ACTION_CARDS[id].label}
              hint={ACTION_CARDS[id].hint}
              cost={costLabel(id)}
              selected={chosen.includes(id)}
              disabled={needsEvent || (!chosen.includes(id) && !canAfford(id))}
              onPress={() => toggle(id)}
            />
          ))}
        </View>
        {/* 내 설비: 한 번 설치한 설비는 끝까지 남음. 켜고 끄기만 하고 카드 칸은 쓰지 않음 */}
        {myEquipmentCards.length ? (
          <View style={{ gap: Spacing.sm }}>
            <AppText weight="bold" style={{ fontSize: 15, color: Colors.text }}>
              내 설비 <AppText variant="caption">(설치함 · 카드 칸을 쓰지 않아요)</AppText>
            </AppText>
            <View style={styles.grid}>
              {myEquipmentCards.map((id) => (
                <ActionTile
                  key={id}
                  label={`${ACTION_CARDS[id].label} ${chosen.includes(id) ? '켬' : '끔'}`}
                  hint={ACTION_CARDS[id].hint}
                  cost={costLabel(id)}
                  selected={chosen.includes(id)}
                  disabled={needsEvent || (!chosen.includes(id) && !canAfford(id))}
                  onPress={() => toggle(id)}
                />
              ))}
            </View>
          </View>
        ) : null}
        {needsEvent ? <AppText variant="caption">위기에 먼저 대응해야 할 일을 고를 수 있어요.</AppText> : null}
        {covered.length ? (
          <AppText variant="caption">위기 대응에 이미 들어 있는 카드({covered.map((id) => ACTION_CARDS[id].label).join(', ')})는 고르지 않아도 돼요.</AppText>
        ) : null}
        {shortOfMoney.length ? (
          <AppText variant="caption" style={{ color: Colors.dangerDark }}>
            예산이 모자라요: {shortOfMoney.map((id) => `${ACTION_CARDS[id].label} ${won(extraCost(id))}`).join(', ')} (남은 예산 {won(budgetLeft)})
          </AppText>
        ) : null}
        <AppText variant="caption">
          매주 기본 경영비(비료·모종·자재) {won(weekMoneyCtx ? Math.round(BASE_PER_CROP / weekMoneyCtx.totalWeeks) : 0)}가 함께 빠져요.
          {income ? ' 이번 주 거둔 토마토 값이 들어와요.' : ''}
        </AppText>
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
  tabs: { flexDirection: 'row', gap: Spacing.xs, backgroundColor: Colors.surfaceMuted, borderRadius: 999, padding: 3 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: Spacing.xs, borderRadius: 999 },
  tabOn: { backgroundColor: Colors.primary },
  meter: { flex: 1 },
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
