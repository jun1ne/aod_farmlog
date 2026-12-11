/**
 * 창업 지원 정보 (담당: 최준원) — 지원사업 · 임대형 스마트팜 · 교육
 *
 * ⚠ 지금은 확인한 자료만 손으로 넣은 목록. 공고·교육 공지를 주기적으로 모으는 스크립트는 만드는 중.
 * 보도에서 가져온 값은 source에 "(보도)"를 붙임. 신청은 원문 사이트에서 함 (앱은 대리 신청하지 않음).
 */
import education from '@/data/education.json';

export type SupportItem = {
  kind: '지원사업' | '임대형' | '교육';
  title: string;
  who: string;
  what: string;
  source: string;
  url?: string;
};

const SMARTFARM_KOREA = 'https://www.smartfarmkorea.net/';

export const SUPPORT_PROGRAMS: SupportItem[] = [
  {
    kind: '지원사업',
    title: '스마트팜 ICT융복합 확산사업 (시설보급)',
    who: '시설원예 농업인 · 농업법인',
    what: '제어기·센서·커튼 등 ICT 장비. 국비 25% · 지방비 30% · 융자 25% · 자부담 20%, 한도 2억 원. 냉난방기는 제외',
    source: '2024 농림축산식품사업 시행지침서',
    url: SMARTFARM_KOREA,
  },
  {
    kind: '지원사업',
    title: '스마트팜 온실 신·개축 지원',
    who: '연동 0.3ha 이상 · 자동화 비닐 또는 유리온실',
    what: '사업단가 철골유리 30만 원/㎡, 파이프비닐 7.5만 원/㎡. 국비 20% · 지방비 30% · 융자 30% · 자부담 20%',
    source: '2026 스마트팜 온실 신·개축 공모 (지자체 공지)',
    url: SMARTFARM_KOREA,
  },
];

export const RENTAL_FARMS: SupportItem[] = [
  { kind: '임대형', title: '함평 임대형 스마트팜', who: '딸기 · 1인 450~500평', what: '연 12만 원 · 3년', source: '2026 모집 (보도)' },
  { kind: '임대형', title: '삼척 임대형 스마트팜', who: '토마토 · 오이', what: '1년 단위 · 최대 6년', source: '2026 모집 (보도)' },
  { kind: '임대형', title: '영동 임대형 스마트팜', who: '토마토 등', what: '3년', source: '2026 모집 (보도)' },
  { kind: '임대형', title: '곡성 임대형 스마트팜', who: '-', what: '감정평가 뒤 임대료 50% 감면', source: '2026 모집 (보도)' },
];

/** 농촌진흥청 지방농촌진흥기관 행사일정 중 오늘 이후의 교육만 (npm run data:education으로 갱신) */
const EDU_WORDS = /교육|강좌|아카데미|스마트팜|창업|귀농|실습/;
export function educationEvents(limit = 3, today = new Date().toISOString().slice(0, 10)): SupportItem[] {
  const data = education as { eventsUpdatedAt: string; events: { center: string; title: string; start: string; end: string | null; place: string | null }[] };
  return data.events
    .filter((e) => (e.end ?? e.start) >= today && EDU_WORDS.test(e.title))
    .sort((a, b) => (a.start < b.start ? -1 : 1))
    .slice(0, limit)
    .map((e) => ({ kind: '교육', title: e.title, who: e.center, what: `${e.start} ~ ${e.end ?? e.start}${e.place ? ` · ${e.place}` : ''}`, source: `농촌진흥청 행사일정 (수집 ${data.eventsUpdatedAt})` }));
}
