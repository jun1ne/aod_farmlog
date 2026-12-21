/**
 * 창업 시뮬레이터 진행 상태 (담당: 최준원)
 * 설계 → (이번 주 설정 → 1주 재생)을 매주 반복 → 리포트. 기기에만 저장 (AsyncStorage farmlog.farm).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { EventChoice } from '@/engine';

import { DEFAULT_PLAN, investmentOf, migratePlan, type BuyKey, type FarmPlan } from './farm-plan';
import { DEFAULT_SETPOINTS, findIssue, fitSetpoints, SETPOINT_OPTIONS, setpointsFor, simulateWeek, type MyWeek, type Setpoints } from './greenhouse';
import { NO_WORK, type HandWork } from './hand-work';
import { newSeason, runWeek, seasonData, type PestPlan, type SeasonCore, type WeekResult } from './season';

const KEY = 'farmlog.farm';
const VERSION = 3; // 12-12 엔진 합치기로 GameState 모양이 바뀜(2) · 12-15 파주 → 농진청 대표 농가 기록(3)

type Saved = {
  version: number;
  plan: FarmPlan;
  started: boolean;
  weekIndex: number;
  core: SeasonCore;
  results: WeekResult[];
  setpoints: Setpoints;
  pestPlan: PestPlan;
  reports?: FarmReport[];
  /** 이번 주 온실에 들어가 직접 한 일 (12-21) */
  work?: HandWork;
};

/** 작기를 끝낸 판 하나 (시작 화면 "지난 리포트"·"최저 처음 돈") */
export type FarmReport = { at: string; plan: FarmPlan; own: number };

type FarmContextValue = {
  /** 저장된 판을 다 불러왔는지 */
  ready: boolean;
  plan: FarmPlan;
  /** 설계를 마치고 운영을 시작했는지 */
  started: boolean;
  weekIndex: number;
  totalWeeks: number;
  finished: boolean;
  core: SeasonCore;
  results: WeekResult[];
  setpoints: Setpoints;
  pestPlan: PestPlan;
  /** 이번 주 온실에 들어가 직접 한 일. 주를 마치면 엔진에 들어가고 비워짐 */
  work: HandWork;
  reports: FarmReport[];
  /** 설계 화면에서 고르는 중인 값 (운영 시작 전) */
  setPlan: (plan: FarmPlan) => void;
  startFarm: (plan: FarmPlan) => void;
  setSetpoints: (sp: Setpoints) => void;
  setPestPlan: (p: PestPlan) => void;
  setWork: (w: HandWork) => void;
  /** 재생이 끝난 주를 엔진에 넣어 진행 */
  /** buy: 위기 선택지에서 함께 들인 장비 (지원 없이 내 돈, 다음 주부터 설정에서 씀) */
  finishWeek: (my: MyWeek, choice?: { choice: EventChoice; title: string }, buy?: BuyKey[]) => WeekResult;
  reset: () => void;
  /** 다음 단계 화면 "결과 저장": 지금 설계를 지난 리포트에 남김 (같은 날 같은 설계는 한 번만) */
  saveReport: () => void;
  /** 개발용: 남은 주를 지금 설정값 그대로(이슈 대응·방제 없이) 한 번에 돌림 */
  skipToEnd: () => void;
  /** 위기(이슈)나 병해충 발생이 없는 주를 지금 설정값 그대로 진행. 진행한 주 수를 돌려줌 */
  skipQuiet: () => number;
};

const FarmContext = createContext<FarmContextValue | null>(null);

export function FarmProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [plan, setPlan] = useState<FarmPlan>(DEFAULT_PLAN);
  const [started, setStarted] = useState(false);
  const [weekIndex, setWeekIndex] = useState(0);
  const [core, setCore] = useState<SeasonCore>(() => newSeason(DEFAULT_PLAN));
  const [results, setResults] = useState<WeekResult[]>([]);
  const [setpoints, setSetpoints] = useState<Setpoints>(DEFAULT_SETPOINTS);
  const [pestPlan, setPestPlan] = useState<PestPlan>(null);
  const [work, setWork] = useState<HandWork>(NO_WORK);
  const [reports, setReports] = useState<FarmReport[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return;
        const s = JSON.parse(raw) as Saved;
        if (s.version !== VERSION) {
          // 예전 판은 온실 기록이 달라 이어 할 수 없음 → 설계·지난 리포트만 살리고 처음부터
          if (s.version === 2) {
            setPlan(migratePlan(s.plan));
            setReports(s.reports ?? []);
          }
          return;
        }
        const plan0 = migratePlan(s.plan);
        setPlan(plan0);
        setStarted(s.started);
        setWeekIndex(s.weekIndex);
        setCore(s.core);
        setResults(s.results);
        // 고를 수 있는 값이 바뀌었으면(12-14 시안 맞춤) 가장 가까운 값으로
        const near = <V extends number>(v: V, opts: V[]) => opts.reduce((b, o) => (Math.abs(o - v) < Math.abs(b - v) ? o : b), opts[0]);
        const h = s.setpoints.heatNight;
        const nights = SETPOINT_OPTIONS.heatNight.filter((v): v is number => v !== null);
        setSetpoints(fitSetpoints(plan0, {
          ...s.setpoints,
          heatNight: h === null ? null : near(h, nights),
          ventDay: near(s.setpoints.ventDay, SETPOINT_OPTIONS.ventDay),
        }));
        setPestPlan(s.pestPlan);
        setWork(s.work ?? NO_WORK);
        setReports(s.reports ?? []);
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (!ready) return;
    const s: Saved = { version: VERSION, plan, started, weekIndex, core, results, setpoints, pestPlan, reports, work };
    AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(() => {});
  }, [ready, plan, started, weekIndex, core, results, setpoints, pestPlan, reports, work]);

  const totalWeeks = useMemo(() => seasonData(plan).weeks.length, [plan]);

  const startFarm = useCallback((p: FarmPlan) => {
    setPlan(p);
    setStarted(true);
    setWeekIndex(0);
    setCore(newSeason(p));
    setResults([]);
    setSetpoints(setpointsFor(p));
    setPestPlan(null);
    setWork(NO_WORK);
  }, []);

  const finishWeek = useCallback(
    (my: MyWeek, choice?: { choice: EventChoice; title: string }, buy?: BuyKey[]) => {
      const out = runWeek(plan, core, weekIndex, my, setpoints, pestPlan, choice, work);
      const after = buy?.length ? { ...plan, bought: [...(plan.bought ?? []), ...buy] } : plan;
      if (after !== plan) setPlan(after);
      setCore(out.core);
      setResults((r) => [...r, out.result]);
      setWeekIndex((i) => i + 1);
      setPestPlan(null);
      setWork(NO_WORK);
      if (weekIndex + 1 >= totalWeeks) {
        setReports((r) => [...r, { at: new Date().toISOString().slice(0, 10), plan: after, own: investmentOf(after).own }]);
      }
      return out.result;
    },
    [plan, core, weekIndex, setpoints, pestPlan, work, totalWeeks],
  );

  const skipToEnd = useCallback(() => {
    const data = seasonData(plan);
    let c = core, pp = pestPlan;
    const out: WeekResult[] = [];
    for (let i = weekIndex; i < totalWeeks; i++) {
      const my = simulateWeek(data.weeks[i], i, plan, setpoints, data.weather);
      const r = runWeek(plan, c, i, my, setpoints, pp, undefined, i === weekIndex ? work : undefined);
      c = r.core;
      out.push(r.result);
      pp = null;
    }
    if (!out.length) return;
    setCore(c);
    setResults((r) => [...r, ...out]);
    setWeekIndex(totalWeeks);
    setPestPlan(null);
    setWork(NO_WORK);
    setReports((r) => [...r, { at: new Date().toISOString().slice(0, 10), plan, own: investmentOf(plan).own }]);
  }, [plan, core, weekIndex, setpoints, pestPlan, work, totalWeeks]);

  const skipQuiet = useCallback(() => {
    const data = seasonData(plan);
    let c = core, pp = pestPlan;
    const out: WeekResult[] = [];
    for (let i = weekIndex; i < totalWeeks; i++) {
      const my = simulateWeek(data.weeks[i], i, plan, setpoints, data.weather);
      if (findIssue(my)) break; // 위기가 있는 주는 직접 재생해서 대응
      const r = runWeek(plan, c, i, my, setpoints, pp, undefined, i === weekIndex ? work : undefined);
      c = r.core;
      out.push(r.result);
      pp = null;
      if (r.result.outbreaks.length) break; // 병해충이 생기면 멈춰서 방제를 고르게
    }
    if (!out.length) return 0;
    const end = weekIndex + out.length;
    setCore(c);
    setResults((r) => [...r, ...out]);
    setWeekIndex(end);
    setPestPlan(null);
    setWork(NO_WORK);
    if (end >= totalWeeks) setReports((r) => [...r, { at: new Date().toISOString().slice(0, 10), plan, own: investmentOf(plan).own }]);
    return out.length;
  }, [plan, core, weekIndex, setpoints, pestPlan, work, totalWeeks]);

  const saveReport = useCallback(() => {
    const at = new Date().toISOString().slice(0, 10);
    setReports((r) => (r.some((x) => x.at === at && JSON.stringify(x.plan) === JSON.stringify(plan)) ? r : [...r, { at, plan, own: investmentOf(plan).own }]));
  }, [plan]);

  const reset = useCallback(() => {
    setStarted(false);
    setWeekIndex(0);
    setResults([]);
    setCore(newSeason(plan));
    setPestPlan(null);
    setWork(NO_WORK);
  }, [plan]);

  const value: FarmContextValue = {
    ready, plan, started, weekIndex, totalWeeks, finished: started && weekIndex >= totalWeeks,
    core, results, setpoints, pestPlan, work, reports,
    setPlan, startFarm, setSetpoints, setPestPlan, setWork, finishWeek, reset, saveReport, skipToEnd, skipQuiet,
  };
  return <FarmContext.Provider value={value}>{children}</FarmContext.Provider>;
}

export function useFarm() {
  const v = useContext(FarmContext);
  if (!v) throw new Error('FarmProvider 안에서만 쓸 수 있어요');
  return v;
}
