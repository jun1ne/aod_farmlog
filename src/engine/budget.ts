/**
 * 예산·매출 계산 (담당: 최준원, 12-09)
 * 근거·출처·계산 예시: docs/코드설명/08_예산_근거.txt
 *
 * 기준 면적은 10a(1,000㎡). 카드 비용은 세 종류로 나눔
 *  ① 설비(보온 커튼·차광막·포그·보광등): 처음 쓸 때 설치, 설치비는 "이번 작기 몫"(설치비 ÷ 내용연수 ÷ 1년 작기 수)만.
 *     설치한 뒤에는 운영비만 (보광등 전기료 등)
 *  ② 소모(병·해충 방제, 물 더 주기, 난방): 쓸 때마다. 난방은 그 주 실측 온도로 등유 양을 계산
 *  ③ 일손(환기·곁순 따기·아랫잎 따기·비닐 닦기): 0원 — 농산물소득조사 경영비에 농가 본인 노동은 들어가지 않음
 * 매출 = 목표 수확량(kg) × 수확률 × 상품 비율 × 수확한 달의 kg당 가격(2025 KAMIS). 비상품은 0원
 *
 * 게임 진행: applyWeek가 weekMoney로 그 주 장부 줄을 만들어 예산에서 빼고(수확한 주엔 매출을 더함) WeekLog.money에 남김.
 * 화면은 cardCost·choiceCost로 금액을 보여 주고 예산이 모자라면 막음. 결과 화면은 budgetReport로 판 전체를 합산.
 */
import PRICE from '@/data/price.json';

import { computeCalendar } from './growth';
import type { CardId, EquipmentId, EventChoice, GameSettings, GameState, MoneyItem, WeekData } from './types';

// ───────── 기준값 (출처는 08_예산_근거.txt 번호) ─────────

/** 기준 면적 10a = 1,000㎡ (소득조사·지원사업 단가·재식 주수가 모두 10a 기준) */
export const AREA_M2 = 1000;

/** 목표 수확량(총수량, kg/10a): 길잡이 표 9-6 3화방 적심 관행구 9,821kg (상품 7,440kg) [근거 1] */
export const TARGET_KG = 9800;

/** 1년에 짓는 작기 수: 반촉성(봄) + 억제(가을) = 2 */
const CROPS_PER_YEAR = 2;

/** 설비: 설치비(원/10a)·내용연수(년)·켤 때 한 주 운영비(원) */
export const EQUIPMENT: Record<EquipmentId, { label: string; install: number; years: number; weekly: number; note: string }> = {
  // 다겹보온커튼 수평권취식 기준단가 13,000원/㎡ [근거 3]
  curtain: { label: '보온 커튼', install: 13_000 * AREA_M2, years: 5, weekly: 0, note: '다겹보온커튼 13,000원/㎡' },
  // 차광막 200만 원/330㎡ ≈ 6,000원/㎡ [근거 4]
  shade: { label: '차광막', install: 6_000 * AREA_M2, years: 5, weekly: 0, note: '차광막 약 6,000원/㎡' },
  // 저압 포그 4,500 — 단위 표기가 없어 원/㎡로 봄 [근거 4, 게임 설정값]
  fog: { label: '포그(미세 분무)', install: 4_500 * AREA_M2, years: 5, weekly: 10_000, note: '포그 4,500원/㎡(단위 가정)' },
  // LED 보광 3.3㎡당 약 20만 원 [근거 5], 전기료는 아래 LIGHTING_WEEKLY
  lighting: { label: '보광등', install: Math.round((200_000 / 3.3) * AREA_M2), years: 10, weekly: 0, note: 'LED 3.3㎡당 약 20만 원' },
};

/** 보광등 한 주 전기료: 40W/㎡ × 1,000㎡ × 하루 4시간 × 7일 = 1,120kWh × 농사용(을) 저압 65.9원/kWh [근거 6, 전력·시간은 게임 설정값] */
const LIGHTING_KWH_WEEK = (40 * AREA_M2 * 4 * 7) / 1000;
const ELECTRIC_WON_KWH = 65.9;
export const LIGHTING_WEEKLY = Math.round(LIGHTING_KWH_WEEK * ELECTRIC_WON_KWH);

/** 소모: 한 번 쓸 때 (원/10a) */
export const CONSUMABLE: Partial<Record<CardId, { cost: number; note: string }>> = {
  // 연간 농약비 상위 농가 79만 원/10a [근거 7] ÷ 연 20회(게임 설정값)
  fungicide: { cost: 39_500, note: '연간 농약비 79만 원 ÷ 20회' },
  pestControl: { cost: 39_500, note: '연간 농약비 79만 원 ÷ 20회' },
  // 무기질 비료비(양액) 하위·상위 평균 65만 원/년 ÷ 52주 [근거 7]
  water: { cost: 12_500, note: '양액(무기질 비료) 한 주 몫' },
};

/**
 * 기본 경영비(비료·모종·자재·기본 시설 등, 원/작기): 2024 토경 경영비 976.8만 원/년 × (1 − 광열·농약 비중 23.3%) ÷ 1년 2작기 [근거 2·7]
 * 광열(난방·전기)과 농약은 카드로 따로 내므로 뺌. 설비 상각과 같게 1년을 작기 수로 나눔
 */
export const BASE_PER_CROP = Math.round((9_768_000 * (1 - 0.233)) / 2);

/** 난방 [근거 8]: 단층 비닐 열관류율 6.8W/㎡·℃ × 피복 면적(바닥의 1.4배) × (설정 온도 − 실측) → 등유 */
const HEAT = {
  setTemp: 12, // 난방 설정 온도 °C (게임 설정값)
  uValue: 6.8, // W/㎡·℃
  coverRatio: 1.4, // 피복 면적 ÷ 바닥 면적 (게임 설정값)
  keroseneMJ: 36.7, // 등유 1L 발열량 MJ (에너지법 열량 환산 기준)
  boilerEff: 0.85, // 보일러 효율 (게임 설정값)
  keroseneWon: 1_119, // 2025 면세 등유 평균 원/L
  curtainSave: 0.5, // 보온 커튼 켜면 난방비 절감
};
/** 센서 한 칸 = 30분 (한 주 336칸) */
const SLOT_HOURS = 0.5;

// ───────── 계산 ─────────

/** 설비 설치비 중 이번 작기 몫 */
export function installShare(id: EquipmentId) {
  const e = EQUIPMENT[id];
  return Math.round(e.install / e.years / CROPS_PER_YEAR);
}

/** 설비를 켠 주의 운영비 */
export function runningCost(id: EquipmentId) {
  return id === 'lighting' ? LIGHTING_WEEKLY : EQUIPMENT[id].weekly;
}

/** 설비 카드 (나머지 카드는 소모 또는 일손) */
export const CARD_EQUIPMENT: Partial<Record<CardId, EquipmentId>> = { curtain: 'curtain', shade: 'shade', lighting: 'lighting' };
/** 설비를 쓰는 위기 선택 */
export const CHOICE_EQUIPMENT: Partial<Record<string, EquipmentId>> = {
  'vent-shade': 'shade',
  fog: 'fog',
  curtain: 'curtain',
  lighting: 'lighting',
};

/** 그 주 난방에 드는 등유(L)와 돈. 실측 온도가 설정 온도보다 낮은 칸만 데움 */
export function heatingCost(week: WeekData, curtainOn: boolean) {
  let degreeHours = 0;
  for (const t of week.temp) if (t !== null && t < HEAT.setTemp) degreeHours += (HEAT.setTemp - t) * SLOT_HOURS;
  const joules = HEAT.uValue * AREA_M2 * HEAT.coverRatio * degreeHours * 3600 * (curtainOn ? 1 - HEAT.curtainSave : 1);
  const liters = joules / (HEAT.keroseneMJ * 1e6 * HEAT.boilerEff);
  return { liters: Math.round(liters), cost: Math.round(liters * HEAT.keroseneWon), degreeHours: Math.round(degreeHours) };
}

/** 카드 한 장 값: 설비는 설치 전이면 설치 몫 + 운영비, 설치 뒤엔 운영비만. 소모는 정해진 값, 일손은 0원 */
export function cardCost(id: CardId, installed: readonly EquipmentId[] = []) {
  const eq = CARD_EQUIPMENT[id];
  if (eq) return (installed.includes(eq) ? 0 : installShare(eq)) + runningCost(eq);
  return CONSUMABLE[id]?.cost ?? 0;
}

/** 위기 선택 값: 설비 선택은 카드와 같고, "난방 더 하기"는 그 주 실측 온도로 계산 */
export function choiceCost(
  choice: Pick<EventChoice, 'id'> | undefined,
  week: WeekData,
  installed: readonly EquipmentId[] = [],
  curtainOn = false,
) {
  if (!choice) return 0;
  const eq = CHOICE_EQUIPMENT[choice.id];
  if (eq) return (installed.includes(eq) ? 0 : installShare(eq)) + runningCost(eq);
  if (choice.id === 'heat') return heatingCost(week, curtainOn || installed.includes('curtain')).cost;
  return 0;
}

/** 달(1~12)의 kg당 가격. 그 달 자료가 없으면 가장 가까운 달 */
export function priceOf(month: number) {
  const months = PRICE.months as { month: number; avg: number }[];
  const near = [...months].sort((a, b) => Math.abs(a.month - month) - Math.abs(b.month - month))[0];
  return near?.avg ?? 0;
}

/** 주마다 수확 비율(합 1): 생육 달력에서 화방이 익은 주에 그 화방 몫(화방 수로 똑같이 나눔) */
export function harvestShareByWeek(weeks: WeekData[], settings: GameSettings) {
  const cal = computeCalendar(weeks, settings);
  const ripe = cal.trusses.filter((t) => t.harvestDay !== null);
  const share = new Map<number, number>();
  for (const t of ripe) {
    const week = Math.min(Math.floor((t.harvestDay as number) / 7) + 1, cal.totalWeeks);
    share.set(week, (share.get(week) ?? 0) + 1 / ripe.length);
  }
  // 익은 화방이 하나도 없으면 마지막 주에 모두
  if (!ripe.length) share.set(cal.totalWeeks, 1);
  return share;
}

/** 그 주 장부를 만들 때 필요한 판 정보 (game-store가 채움) */
export type WeekMoneyCtx = {
  /** 진행하는 주 수 (기본 경영비를 주마다 나눔, 합하면 BASE_PER_CROP) */
  totalWeeks: number;
  /** 이번 주에 거두는 몫(0~1, harvestShareByWeek) */
  harvestShare: number;
  /** 수확할 때의 수확률·상품 비율 % (그 시점 summarize 값) */
  harvestPct: number;
  qualityPct: number;
};

/**
 * 한 주의 돈: 고른 카드·위기 선택·기본 경영비를 쓰고, 수확하는 주면 매출을 더함
 * spent·income은 원, installed는 이번 주까지 설치된 설비
 */
export function weekMoney(
  installedBefore: readonly EquipmentId[],
  week: WeekData,
  cards: CardId[],
  choice: Pick<EventChoice, 'id' | 'label'> | undefined,
  ctx: WeekMoneyCtx,
) {
  const items: MoneyItem[] = [];
  const installed = [...installedBefore];
  const runEquipment = (id: EquipmentId, group: MoneyItem['group']) => {
    if (!installed.includes(id)) {
      installed.push(id);
      const e = EQUIPMENT[id];
      items.push({
        group: '설비 설치',
        label: e.label,
        detail: `설치비 ${won(e.install)} 중 이번 작기 몫 (${e.years}년·1년 ${CROPS_PER_YEAR}작기로 나눔)`,
        amount: installShare(id),
      });
    }
    items.push({ group, label: `${EQUIPMENT[id].label} 켜기`, detail: '', amount: runningCost(id) });
  };

  const curtainOn = cards.includes('curtain') || choice?.id === 'curtain';
  for (const id of cards) {
    const eq = CARD_EQUIPMENT[id];
    if (eq) runEquipment(eq, '설비 운영');
    else if (CONSUMABLE[id]) items.push({ group: '소모', label: CARD_LABEL[id], detail: '', amount: CONSUMABLE[id]!.cost });
    else items.push({ group: '일손', label: CARD_LABEL[id], detail: '', amount: 0 });
  }
  if (choice) {
    const eq = CHOICE_EQUIPMENT[choice.id];
    if (eq) runEquipment(eq, '위기 대응');
    else if (choice.id === 'heat') {
      const h = heatingCost(week, curtainOn || installed.includes('curtain'));
      items.push({ group: '위기 대응', label: '난방 더 하기', detail: '', amount: h.cost, liters: h.liters });
    }
  }
  items.push({ group: '기본 경영비', label: '비료·모종·자재·기본 시설', detail: '', amount: Math.round(BASE_PER_CROP / ctx.totalWeeks) });

  if (ctx.harvestShare > 0) {
    const kg = Math.round(TARGET_KG * (ctx.harvestPct / 100) * (ctx.qualityPct / 100) * ctx.harvestShare);
    const price = priceOf(Number(week.startDate.slice(5, 7)));
    items.push({ group: '매출', label: `${week.week}주 차 수확`, detail: `${kg.toLocaleString()}kg × ${price.toLocaleString()}원`, amount: kg * price, kg });
  }

  const income = items.filter((i) => i.group === '매출').reduce((s, i) => s + i.amount, 0);
  const spent = items.filter((i) => i.group !== '매출').reduce((s, i) => s + i.amount, 0);
  return { items, spent, income, installed };
}

export type LedgerItem = MoneyItem;
export type LedgerGroup = MoneyItem['group'];
export type BudgetReport = {
  revenue: number;
  cost: number;
  profit: number;
  /** 소득률 % = 순이익 ÷ 매출 */
  profitRate: number;
  harvestKg: number;
  items: LedgerItem[];
};

/**
 * 한 판 장부 합산 (결과 화면): 주마다 남긴 WeekLog.money를 종류·이름별로 묶음.
 * money가 없는 기록(검증 스크립트 등)은 같은 규칙(weekMoney)으로 다시 계산하고, 매출은 최종 수확률로.
 */
export function budgetReport(
  state: Pick<GameState, 'log'>,
  weeks: WeekData[],
  settings: GameSettings,
  result: { harvestPct: number; qualityPct: number },
): BudgetReport {
  // 기본 경영비를 나누는 주 수 = 게임에서 진행하는 주 수 (game-store와 같음)
  const totalWeeks = weeks.length || state.log.length;
  let lines: MoneyItem[];
  if (state.log.length && state.log.every((l) => l.money)) {
    lines = state.log.flatMap((l) => l.money!);
  } else {
    const share = harvestShareByWeek(weeks, settings);
    let installed: EquipmentId[] = [];
    lines = [];
    for (const l of state.log) {
      const week = weeks[l.week - 1];
      if (!week) continue;
      const choice = l.event ? { id: l.event.choiceId, label: '' } : undefined;
      const m = weekMoney(installed, week, l.cards, choice, { totalWeeks, harvestShare: share.get(l.week) ?? 0, ...result });
      installed = m.installed;
      lines.push(...m.items);
    }
  }

  // 묶기: 매출·설치는 줄 그대로, 나머지는 같은 이름끼리 합침
  const items: LedgerItem[] = [];
  const grouped = new Map<string, { item: LedgerItem; n: number; liters: number }>();
  for (const line of lines) {
    if (line.group === '매출' || line.group === '설비 설치') {
      items.push(line);
      continue;
    }
    const key = `${line.group}|${line.label}`;
    const g = grouped.get(key) ?? { item: { ...line, amount: 0 }, n: 0, liters: 0 };
    g.item.amount += line.amount;
    g.n += 1;
    g.liters += line.liters ?? 0;
    grouped.set(key, g);
  }
  for (const { item, n, liters } of grouped.values()) {
    const detail =
      item.group === '기본 경영비'
        ? n >= totalWeeks
          ? '한 작기 몫 (실제 농가 1년 경영비의 절반)'
          : `${n}주 × ${won(Math.round(item.amount / n))}`
        : item.group === '일손'
          ? `${n}회 · 본인 노동이라 0원`
          : item.label === '난방 더 하기'
            ? `${n}주 · 등유 ${liters.toLocaleString()}L`
            : `${n}회`;
    items.push({ ...item, detail });
  }

  const revenue = items.filter((i) => i.group === '매출').reduce((s, i) => s + i.amount, 0);
  const cost = items.filter((i) => i.group !== '매출').reduce((s, i) => s + i.amount, 0);
  const profit = revenue - cost;
  return {
    revenue,
    cost,
    profit,
    profitRate: revenue > 0 ? Math.round((profit / revenue) * 100) : 0,
    harvestKg: items.reduce((s, i) => s + (i.kg ?? 0), 0),
    items,
  };
}

/** 실제 농가 소득률(2024 농산물소득조사 시설토마토 토경 52.4%) [근거 2] */
export const REAL_PROFIT_RATE = 52.4;

const CARD_LABEL: Record<CardId, string> = {
  vent: '환기창 열기',
  shade: '차광막',
  water: '물 더 주기',
  prune: '곁순 따기',
  curtain: '보온 커튼',
  lighting: '보광등',
  pestControl: '해충 방제',
  fungicide: '병 방제',
};

export function won(n: number) {
  const abs = Math.abs(n);
  const s = abs >= 10_000 ? `${(abs / 10_000).toLocaleString(undefined, { maximumFractionDigits: 1 })}만 원` : `${abs.toLocaleString()}원`;
  return n < 0 ? `−${s}` : s;
}
