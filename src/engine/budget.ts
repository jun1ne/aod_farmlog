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
 * ⚠ 게임 진행 중 예산 차감(apply-week)·카드 금액(cards.ts)과는 아직 연결 안 함 → 서우님과 맞춘 뒤 연결
 */
import PRICE from '@/data/price.json';

import { computeCalendar } from './growth';
import type { CardId, GameSettings, GameState, WeekData } from './types';

// ───────── 기준값 (출처는 08_예산_근거.txt 번호) ─────────

/** 기준 면적 10a = 1,000㎡ (소득조사·지원사업 단가·재식 주수가 모두 10a 기준) */
export const AREA_M2 = 1000;

/** 목표 수확량(총수량, kg/10a): 길잡이 표 9-6 3화방 적심 관행구 9,821kg (상품 7,440kg) [근거 1] */
export const TARGET_KG = 9800;

/** 1년에 짓는 작기 수: 반촉성(봄) + 억제(가을) = 2 */
const CROPS_PER_YEAR = 2;

/** 설비: 설치비(원/10a)·내용연수(년)·켤 때 한 주 운영비(원) */
type Equipment = 'curtain' | 'shade' | 'fog' | 'lighting';
export const EQUIPMENT: Record<Equipment, { label: string; install: number; years: number; weekly: number; note: string }> = {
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
export function installShare(id: Equipment) {
  const e = EQUIPMENT[id];
  return Math.round(e.install / e.years / CROPS_PER_YEAR);
}

/** 그 주 난방에 드는 등유(L)와 돈. 실측 온도가 설정 온도보다 낮은 칸만 데움 */
export function heatingCost(week: WeekData, curtainOn: boolean) {
  let degreeHours = 0;
  for (const t of week.temp) if (t !== null && t < HEAT.setTemp) degreeHours += (HEAT.setTemp - t) * SLOT_HOURS;
  const joules = HEAT.uValue * AREA_M2 * HEAT.coverRatio * degreeHours * 3600 * (curtainOn ? 1 - HEAT.curtainSave : 1);
  const liters = joules / (HEAT.keroseneMJ * 1e6 * HEAT.boilerEff);
  return { liters: Math.round(liters), cost: Math.round(liters * HEAT.keroseneWon), degreeHours: Math.round(degreeHours) };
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
    const week = Math.floor((t.harvestDay as number) / 7) + 1;
    share.set(week, (share.get(week) ?? 0) + 1 / ripe.length);
  }
  // 익은 화방이 하나도 없으면 마지막 주에 모두
  if (!ripe.length) share.set(cal.totalWeeks, 1);
  return share;
}

export type LedgerItem = { group: LedgerGroup; label: string; detail: string; amount: number };
export type LedgerGroup = '매출' | '설비 설치' | '설비 운영' | '소모' | '위기 대응' | '기본 경영비' | '일손';
export type BudgetReport = {
  revenue: number;
  cost: number;
  profit: number;
  /** 소득률 % = 순이익 ÷ 매출 */
  profitRate: number;
  harvestKg: number;
  items: LedgerItem[];
  /** 주마다 수확 kg·매출 (플레이 화면 "이번 주 수확"용) */
  harvestByWeek: { week: number; kg: number; price: number; revenue: number }[];
};

/** 위기 선택 → 설비 설치 / 난방 / 비용 없음 */
const CHOICE_EQUIPMENT: Record<string, Equipment | undefined> = {
  'vent-shade': 'shade',
  fog: 'fog',
  curtain: 'curtain',
  lighting: 'lighting',
};

/**
 * 한 판의 매출·비용을 장부로 계산 (결과 화면용)
 * 판 기록(state.log)의 카드·위기 선택만 보고 계산하므로 게임 진행 로직은 바꾸지 않음
 */
export function budgetReport(
  state: GameState,
  weeks: WeekData[],
  settings: GameSettings,
  result: { harvestPct: number; qualityPct: number },
): BudgetReport {
  const items: LedgerItem[] = [];
  const installed = new Set<Equipment>();
  const counts = new Map<string, { group: LedgerGroup; label: string; n: number; amount: number; extra: number }>();
  const add = (group: LedgerGroup, label: string, amount: number, extra = 0) => {
    const key = `${group}|${label}`;
    const prev = counts.get(key) ?? { group, label, n: 0, amount: 0, extra: 0 };
    counts.set(key, { ...prev, n: prev.n + 1, amount: prev.amount + amount, extra: prev.extra + extra });
  };
  const runEquipment = (id: Equipment, group: LedgerGroup = '설비 운영') => {
    if (!installed.has(id)) {
      installed.add(id);
      const e = EQUIPMENT[id];
      items.push({
        group: '설비 설치',
        label: e.label,
        detail: `설치비 ${won(e.install)} 중 이번 작기 몫 (${e.years}년·1년 ${CROPS_PER_YEAR}작기로 나눔)`,
        amount: installShare(id),
      });
    }
    const weekly = id === 'lighting' ? LIGHTING_WEEKLY : EQUIPMENT[id].weekly;
    add(group, `${EQUIPMENT[id].label} 켜기`, weekly);
  };

  for (const l of state.log) {
    const week = weeks[l.week - 1];
    const curtainOn = l.cards.includes('curtain') || l.event?.choiceId === 'curtain';
    for (const id of l.cards) {
      if (id === 'curtain' || id === 'shade' || id === 'lighting') runEquipment(id);
      else if (CONSUMABLE[id]) add('소모', cardLabel(id), CONSUMABLE[id]!.cost);
      else add('일손', cardLabel(id), 0);
    }
    if (l.event && week) {
      const choiceId = l.event.choiceId;
      const eq = CHOICE_EQUIPMENT[choiceId];
      if (eq) runEquipment(eq, '위기 대응');
      else if (choiceId === 'heat') {
        const h = heatingCost(week, curtainOn);
        add('위기 대응', '난방 더 하기', h.cost, h.liters);
      }
    }
  }
  for (const c of counts.values()) {
    if (c.group === '일손') {
      items.push({ group: '일손', label: c.label, detail: `${c.n}회 · 본인 노동이라 0원`, amount: 0 });
      continue;
    }
    const detail = c.label === '난방 더 하기' ? `${c.n}주 · 등유 ${c.extra.toLocaleString()}L` : `${c.n}회`;
    items.push({ group: c.group, label: c.label, detail, amount: c.amount });
  }
  // 끝까지 안 한 판이면 한 주 몫씩만 (작기 주 수로 나눔)
  const totalWeeks = computeCalendar(weeks, settings).totalWeeks;
  const baseWeekly = Math.round(BASE_PER_CROP / totalWeeks);
  const weeksPlayed = Math.min(state.log.length, totalWeeks);
  items.push({
    group: '기본 경영비',
    label: '비료·모종·자재·기본 시설',
    detail: weeksPlayed === totalWeeks ? '한 작기 몫 (실제 농가 1년 경영비의 절반)' : `${weeksPlayed}주 × ${won(baseWeekly)}`,
    amount: weeksPlayed === totalWeeks ? BASE_PER_CROP : baseWeekly * weeksPlayed,
  });

  // 매출
  const harvestKg = TARGET_KG * (result.harvestPct / 100) * (result.qualityPct / 100);
  const share = harvestShareByWeek(weeks, settings);
  const harvestByWeek = [...share.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([w, s]) => {
      const date = weeks[Math.min(w, weeks.length) - 1]?.startDate ?? weeks[weeks.length - 1].startDate;
      const price = priceOf(Number(date.slice(5, 7)));
      const kg = Math.round(harvestKg * s);
      return { week: w, kg, price, revenue: kg * price };
    });
  for (const h of harvestByWeek)
    items.unshift({ group: '매출', label: `${h.week}주 차 수확`, detail: `${h.kg.toLocaleString()}kg × ${h.price.toLocaleString()}원`, amount: h.revenue });

  const revenue = harvestByWeek.reduce((s, h) => s + h.revenue, 0);
  const cost = items.filter((i) => i.group !== '매출').reduce((s, i) => s + i.amount, 0);
  const profit = revenue - cost;
  return {
    revenue,
    cost,
    profit,
    profitRate: revenue > 0 ? Math.round((profit / revenue) * 100) : 0,
    harvestKg: Math.round(harvestKg),
    items,
    harvestByWeek,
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
function cardLabel(id: CardId) {
  return CARD_LABEL[id];
}

export function won(n: number) {
  const abs = Math.abs(n);
  const s = abs >= 10_000 ? `${(abs / 10_000).toLocaleString(undefined, { maximumFractionDigits: 1 })}만 원` : `${abs.toLocaleString()}원`;
  return n < 0 ? `−${s}` : s;
}
