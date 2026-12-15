/**
 * 대표 농가 1시간 데이터 (담당: 박서우). `npm run data:farms`(data/make-rda-farms.mjs)가 만든 JSON을 불러옴.
 * 농촌진흥청 스마트팜 현장 농가 데이터(완숙토마토)의 실제 기록. 모든 농가는 비닐 연동이고 겨울에 난방한 기록임
 * (밤 난방 추정 온도 nightHeatSet). 고른 이유와 형식은 README "데이터 형식".
 */
import cheorwon from './farms/cheorwon.json';
import gimje from './farms/gimje.json';
import gwangju from './farms/gwangju.json';
import sacheon from './farms/sacheon.json';

export type FarmRegionId = 'gwangju' | 'sacheon' | 'gimje' | 'cheorwon';

export type FarmCrop = {
  /** 하반기 / 상반기 / 장기재배 / 봄~가을 */
  label: string;
  /** 정식일 YYYY-MM-DD */
  plant: string;
  /** 이 작기 환경 기록 첫날~마지막 날 */
  from: string;
  to: string;
  house: string;
  /** 면적(평, 3.3㎡)·재식밀도(주/평) — 원본 단위 */
  areaPyeong: number;
  density: number;
  /** 실제 출하량 kg (검증용, 기록이 온전한 사천·김제만) */
  shipKg?: number;
  /** 원본 위치 예: "2023년 데이터 사천 31번 농가 1작기" */
  record: string;
  /** 이 작기가 차지하는 시간 칸 (start부터 0) */
  hourFrom: number;
  hourTo: number;
};

export type FarmEstimate = {
  /** 'inside.temp' | 'inside.humidity' | 'inside.co2' | 'outside.temp' | 'outside.solar' */
  field: string;
  /** 'YYYY-MM-DDTHH' (첫 시각·마지막 시각) */
  from: string;
  to: string;
  hours: number;
  /**
   * borrow 이웃 농가 기록 / weekFill 앞뒤 7일 같은 시각 평균 / interpolate 24시간 이하 직선 + 이웃 날 모양 /
   * asos 기상청 관측 + 농장과의 시각별 차이 / outsideModel 바깥 + 시각별 안팎 차이 / hourMean 가까운 기록의 시각별 평균
   */
  method: 'borrow' | 'weekFill' | 'interpolate' | 'asos' | 'outsideModel' | 'hourMean';
  why: string;
};

/** 농장 바깥 센서와 기상청 비교 (기온 차이 = 농장 − 기상청) */
export type WeatherCheck = {
  hours: number;
  tempBias: number;
  tempMae: number;
  tempR: number;
  /** 일사 하루 합 농장 ÷ 기상청 (관측소에 일사가 없으면 null) */
  solarRatio: number | null;
  solarR: number | null;
  solarDays: number;
};

export type FarmData = {
  id: FarmRegionId;
  name: string;
  source: string;
  /** 이 지역 대표 재배 방식 */
  pattern: string;
  reason: string;
  /** 첫 칸 날짜 (00시) */
  start: string;
  hours: number;
  crops: FarmCrop[];
  /** 값마다 추정한 시간 수, 남은 빈 칸 수 (작기 사이 휴작만 빈 칸). 키 예: 'inside.temp' */
  filled: Record<string, number>;
  missing: Record<string, number>;
  /** 실측이 아닌 구간 (화면·발표에서 "추정값" 표시용) */
  estimated: FarmEstimate[];
  /** 정식 뒤 환경 기록이 실제로 시작된 날 (그 전은 추정, 김제만) */
  recordFrom?: string;
  /** 가까운 기상청 관측소와 비교한 결과(보정 전·후)와 바깥 값 보정 내역 */
  weather: {
    station: string;
    stationId: number;
    source: string;
    solar: boolean;
    before: WeatherCheck;
    after: WeatherCheck;
    /** radiation 햇빛에 데워진 센서 기온 보정 / scale 일사 비율 보정 / replace 다른 관측소 값으로 바꿈 */
    corrections: { field: string; method: 'radiation' | 'scale' | 'replace'; factor: number; why: string }[];
    /** 일사를 다른 관측소 값으로 바꾼 경우(광주 ← 수원 119): 그 관측소와 바꾸기 전 농장 센서를 비교한 값 */
    solarFrom?: { station: string; stationId: number; check: WeatherCheck };
  };
  /** 농가의 밤 난방 온도 추정 ℃ (바깥 0℃ 이하 새벽 0~4시 온실 안 중간값) */
  nightHeatSet: number | null;
  nightHeatSetHours: number;
  /** 1시간 간격, 값이 없으면 null. 일사는 MJ/㎡ (기상청 날씨 JSON과 같은 단위) */
  inside: { temp: (number | null)[]; humidity: (number | null)[]; co2: (number | null)[] };
  outside: { temp: (number | null)[]; solar: (number | null)[] };
};

export const FARM_DATA: Record<FarmRegionId, FarmData> = {
  gwangju: gwangju as FarmData,
  sacheon: sacheon as FarmData,
  gimje: gimje as FarmData,
  cheorwon: cheorwon as FarmData,
};

export const FARM_ORDER: FarmRegionId[] = ['gwangju', 'sacheon', 'gimje', 'cheorwon'];
