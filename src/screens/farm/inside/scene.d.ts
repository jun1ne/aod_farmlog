import type { HandWork, InsideClimate, InsideView } from '@/sim/hand-work';
import type { Setpoints } from '@/sim/greenhouse';

export type InsideTool = 'hand' | 'scissors' | 'basket' | 'water';
export type InsideEvent =
  | { type: 'ready'; sickTotal: number }
  | { type: 'climate'; autoWater: boolean }
  | { type: 'tool'; tool: InsideTool }
  /** 제어기 화면에서 설정값을 바꿈 */
  | { type: 'set'; set: Setpoints }
  /** 직접 한 일이 늘어남 (이번 주 전체) */
  | { type: 'work'; work: HandWork }
  | { type: 'msg'; text: string };
export type InsideOptions = {
  onEvent: (e: InsideEvent) => void;
  farm: InsideView;
  set: Setpoints;
  options: { ventDay: number[]; waterPerDay: number[] };
  work: HandWork;
  climate: (set: Setpoints, night: boolean) => InsideClimate;
  /** 설정 화면 미리보기: 손·조작 없이 저절로 둘러봄 */
  preview?: boolean;
};
export type InsideScene = { setTool: (t: InsideTool) => void; enterVR: () => Promise<void>; dispose: () => void };
export function create(canvas: HTMLCanvasElement, opts: InsideOptions): InsideScene;
