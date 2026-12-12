"""팜로그 로직 검증 엑셀 만들기 (docs/코드설명/07_로직_검증_계획.txt)

입력: docs/검증/결과.json (npm run validate가 만듦), docs/검증/실제값.json (손으로 고치는 실제값),
      docs/검증/상관관계_농가.csv (있으면 ④에 넣음: 농가,지역,작형,예측,실제)
출력: docs/검증/팜로그_로직검증.xlsx, docs/검증/기록.csv (실행마다 한 줄 추가, 지우지 않음)
실행: npm run validate:all, 또는 게임 결과 화면(웹, 개발용)의 [검증 엑셀 열기]

구성: 시트마다 맨 위에 "이 시트에서 보는 것"과 "결론"을 글로 쓰고, 그 아래 표·그래프.
판단은 맞음(초록) / 조금 다름(노랑) / 다름(빨강) / 자료 없음(회색) 넷 중 하나.
수확량 차이·상관계수처럼 계산한 값은 엑셀 수식으로 넣어 셀을 눌러 구한 방법을 볼 수 있게 함.
"""
import csv
import json
import math
import os
import subprocess
from datetime import datetime

from openpyxl import Workbook
from openpyxl.chart import BarChart, LineChart, Reference, ScatterChart, Series
from openpyxl.formatting.rule import CellIsRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter as L

DIR = 'docs/검증'
R = json.load(open(f'{DIR}/결과.json', encoding='utf-8'))
REAL = json.load(open(f'{DIR}/실제값.json', encoding='utf-8'))
MINE = R.get('mine')
try:
    COMMIT = subprocess.run(['git', 'rev-parse', '--short', 'HEAD'], capture_output=True, text=True).stdout.strip()
    DIRTY = bool(subprocess.run(['git', 'status', '--porcelain', '--', 'src'], capture_output=True, text=True).stdout.strip())
except Exception:
    COMMIT, DIRTY = '?', False
VERSION = COMMIT + (' + 커밋 안 한 변경' if DIRTY else '')
NOW = datetime.now().strftime('%Y-%m-%d %H:%M')

CARD = {'vent': '환기', 'shade': '차광', 'water': '물', 'prune': '곁순', 'curtain': '커튼', 'lighting': '보광',
        'pestControl': '해충 방제', 'fungicide': '병 방제'}
COMBOS = ['단동 봄', '단동 가을', '연동 봄', '연동 가을']
KIND = {'heat': '폭염', 'cold': '저온', 'dark': '흐린 날', 'humid': '고습'}

# ───────── 모양 ─────────
FONT = '맑은 고딕'
GREEN, LIGHT, LINE = '2F6B3B', 'EAF3E3', 'C9D6BF'
F_BASE = Font(name=FONT, size=10)
F_BOLD = Font(name=FONT, size=10, bold=True)
F_HEAD = Font(name=FONT, size=10, bold=True, color='FFFFFF')
F_TITLE = Font(name=FONT, size=16, bold=True, color=GREEN)
F_SUB = Font(name=FONT, size=9, color='777777')
F_SEC = Font(name=FONT, size=12, bold=True, color=GREEN)
F_WHAT = Font(name=FONT, size=10, color='444444')
FILL_HEAD = PatternFill('solid', fgColor=GREEN)
FILL_BOX = PatternFill('solid', fgColor=LIGHT)
FILL_INPUT = PatternFill('solid', fgColor='FFF7D6')
FILL_ZEBRA = PatternFill('solid', fgColor='F7FAF5')
SIDE = Side(style='thin', color=LINE)
BOX = Border(left=SIDE, right=SIDE, top=SIDE, bottom=SIDE)
VERDICT = {  # 판단 → (글자색, 배경)
    '맞음': ('1E6B2E', 'D7EFD3'),
    '조금 다름': ('7A5B00', 'FFF0C2'),
    '다름': ('A12A1E', 'F8D5D0'),
    '자료 없음': ('666666', 'E6E6E6'),
}
SIGNED = '+0.0%;-0.0%;0.0%'

wb = Workbook()
wb._named_styles['Normal'].font = F_BASE


def text_width(s):
    """엑셀 열 너비 단위로 글자 폭 어림 (한글 1.8, 그 밖 1)"""
    return sum(1.8 if ord(ch) > 0x2E80 else 1.0 for ch in str(s))


def colour_verdicts(ws, rng):
    for word, (fg, bg) in VERDICT.items():
        ws.conditional_formatting.add(rng, CellIsRule(operator='equal', formula=[f'"{word}"'],
                                                      font=Font(name=FONT, bold=True, color=fg), fill=PatternFill('solid', bgColor=bg)))


class Sheet:
    """시트 하나. self.row = 다음에 쓸 행. 표·글을 위에서 아래로 차례로 쌓음"""

    def __init__(self, name, title, widths):
        if wb.sheetnames == ['Sheet']:
            self.ws = wb.active
            self.ws.title = name
        else:
            self.ws = wb.create_sheet(name)
        ws = self.ws
        ws.sheet_view.showGridLines = False
        self.widths = widths
        for i, w in enumerate(widths, 1):
            ws.column_dimensions[L(i)].width = w
        self.ncol = len(widths)
        self.heights = {}
        ws.cell(row=1, column=1, value=title).font = F_TITLE
        ws.row_dimensions[1].height = 28
        ws.cell(row=2, column=1, value=f'실행 {NOW}  ·  로직 버전 {VERSION}  ·  2025년 실측 온실 데이터').font = F_SUB
        self.row = 4
        ws.page_setup.orientation = 'landscape'
        ws.page_setup.fitToWidth = 1
        ws.page_setup.fitToHeight = 0
        ws.sheet_properties.pageSetUpPr.fitToPage = True

    def need(self, r, c1, c2, value, bold=False):
        """r행 c1~c2칸(합친 칸)에 value가 다 보이도록 행 높이 기록"""
        if value is None or (isinstance(value, str) and value.startswith('=')):
            return
        width = sum(self.widths[c - 1] for c in range(c1, c2 + 1)) - 2
        lines = sum(max(1, math.ceil(text_width(p) * (1.1 if bold else 1.0) / max(width, 4))) for p in str(value).split('\n'))
        self.heights[r] = max(self.heights.get(r, 17), lines * 15 + 6)

    def para(self, value, *, font=F_BASE, fill=None, span=None, gap=0):
        """여러 칸을 합친 한 줄 글. 높이는 글 길이에 맞춤"""
        r, span = self.row, span or self.ncol
        if span > 1:
            self.ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=span)
        c = self.ws.cell(row=r, column=1, value=value)
        c.font = font
        c.alignment = Alignment(wrap_text=True, vertical='center', indent=1 if fill else 0)
        if fill:
            for k in range(1, span + 1):
                self.ws.cell(row=r, column=k).fill = fill
        self.need(r, 1, span, value, bold=font.bold)
        if fill:
            self.heights[r] += 10
        self.row += 1 + gap
        return r

    def section(self, title):
        self.row += 1
        self.para(title, font=F_SEC)

    def intro(self, what, conclusion):
        self.para('이 시트에서 보는 것:  ' + what, font=F_WHAT)
        self.row += 1
        self.para('결론\n' + conclusion, font=F_BOLD, fill=FILL_BOX, gap=1)

    def table(self, headers, rows, *, align=None, fmt=None, verdict_col=None, input_cols=(), merge_last=None, spans=None):
        """표 하나. align: 열마다 'l'/'c'/'r'. fmt: {열 번호: 숫자 형식}(시트 열 번호).
        spans: 표의 열마다 (시작 칸, 끝 칸) — 여러 칸을 합쳐 넓은 열을 만듦. merge_last: 마지막 열만 이 칸까지 합침.
        돌려줌: (첫 데이터 행, 끝 데이터 행)"""
        ws, r0 = self.ws, self.row
        n = len(headers)
        align = align or 'l' * n
        if spans is None:
            spans = [(k, k) for k in range(1, n + 1)]
            if merge_last:
                spans[-1] = (n, merge_last)
        for i, vals in enumerate([headers] + rows):
            r = r0 + i
            for j in range(n):
                c1, c2 = spans[j]
                v = vals[j] if j < len(vals) else None
                for k in range(c1, c2 + 1):
                    c = ws.cell(row=r, column=k)
                    c.border = BOX
                    if i == 0:
                        c.fill = FILL_HEAD
                    elif c1 in input_cols:
                        c.fill = FILL_INPUT
                    elif i % 2 == 0:
                        c.fill = FILL_ZEBRA
                c = ws.cell(row=r, column=c1, value=v)
                if i == 0:
                    c.font = F_HEAD
                    c.alignment = Alignment(wrap_text=True, horizontal='center', vertical='center')
                else:
                    a = align[j]
                    c.alignment = Alignment(wrap_text=True, vertical='center', indent=1 if a == 'l' else 0,
                                            horizontal={'l': 'left', 'c': 'center', 'r': 'right'}[a])
                    if fmt and c1 in fmt:
                        c.number_format = fmt[c1]
                if c2 > c1:
                    ws.merge_cells(start_row=r, start_column=c1, end_row=r, end_column=c2)
                self.need(r, c1, c2, f'{v:,.1f}' if isinstance(v, float) else v, bold=(i == 0))
        first, last = r0 + 1, r0 + len(rows)
        if verdict_col and rows:
            colour_verdicts(ws, f'{L(verdict_col)}{first}:{L(verdict_col)}{last}')
            for r in range(first, last + 1):
                ws.cell(row=r, column=verdict_col).font = F_BOLD
                ws.cell(row=r, column=verdict_col).alignment = Alignment(horizontal='center', vertical='center')
        self.row = last + 2
        return first, last

    def chart(self, ch, rows=17):
        self.ws.add_chart(ch, f'A{self.row}')
        self.row += rows

    def finish(self):
        for r, h in self.heights.items():
            self.ws.row_dimensions[r].height = h


def style_chart(ch, title, ytitle=None, xtitle=None, w=22, h=8):
    ch.title = title
    ch.style = 10
    ch.width, ch.height = w, h
    ch.legend.position = 'r'
    ch.legend.overlay = False
    from openpyxl.chart.layout import Layout, ManualLayout
    # 그림 영역을 제목·범례와 안 겹치게 직접 잡음 (왼쪽 축 글자 자리 0.08, 위 제목 0.12, 오른쪽 범례 0.22)
    ch.plot_area.layout = Layout(manualLayout=ManualLayout(layoutTarget='inner', xMode='edge', yMode='edge', x=0.09, y=0.13, w=0.68, h=0.72))
    if xtitle:  # 산점도만 축 이름을 씀 (막대·꺾은선은 제목에 단위)
        ch.x_axis.title = xtitle
        ch.y_axis.title = ytitle
    ch.x_axis.delete = False
    ch.y_axis.delete = False


def pct(v):
    return f'{v:.0f}%'


# ═════════════ 판단 규칙 (요약과 시트가 같은 규칙을 씀) ═════════════
# ① 수확량은 비율로 비교 (12-08): 게임 kg은 열매 수·무게 설정값(근거 없음, 화면에도 안 보임)에서 나와 실제 kg과 비교하지 않음
#   게임: 기본 관리 ÷ 최선 관리 (같은 판)  ↔  실제: 소득 하위 20% 농가 ÷ 상위 20% 농가
FARM = REAL['yield']['farm_ratio']
RULE_RATIO = ('실제 비율 ±10%p 안 = 맞음, ±20%p 안 = 조금 다름',
              '=IF(ABS({v}-{ref})<=0.1,"맞음",IF(ABS({v}-{ref})<=0.2,"조금 다름","다름"))',
              lambda v, ref: '맞음' if abs(v - ref) <= 10 else '조금 다름' if abs(v - ref) <= 20 else '다름')


def find(combo, plan):
    return next((y for y in R['yield'] if y['combo'] == combo and y['plan'] == plan), None)


def ratio(combo, plan='기본'):
    """같은 판 최선 관리 대비 비율(%)"""
    return find(combo, plan)['finalPct'] / find(combo, '최선')['finalPct'] * 100


def top_cause(combo):
    p = next(p for p in R['pest'] if p['combo'] == combo)
    return max(p['firstDays'], key=lambda x: x.get('lossPct', 0), default=None)


def ratio_reason(combo):
    b, v = find(combo, '기본'), ratio(combo)
    if abs(v - FARM) <= 10:
        return '실제 농가 차이와 비슷함'
    if v > FARM:
        return f"기본 관리만 해도 최선의 {v:.0f}% → 관리 차이가 실제보다 작음 (기본 관리 손해: 병해충 {b['pestLossPct']:.0f}%, 생육 {100 - b['growthPct']:.0f}%)"
    c = top_cause(combo)
    if b['pestLossPct'] >= 30:
        return f"기본 관리 손해가 큼: 병해충으로 {b['pestLossPct']:.0f}% 잃음" + (f" (주로 {c['name']})" if c else '')
    return f"기본 관리 손해가 큼: 생육 수확률 {b['growthPct']:.0f}%"


# 병해충 판단: 실측 "+"(5% 미만)는 게임 손실도 작아야, "+++"(10% 초과)는 게임에서도 피해가 생겨야 맞음
CLS = {c['name']: c for c in REAL['pest']['class_nospray']}
LOSS = {(p['combo'], d['name']): d.get('lossPct', 0) for p in R['pest'] for d in p['firstDays']}


def pest_verdict(name):
    vals = [LOSS.get((c, name), 0) for c in COMBOS]
    mx = max(vals)
    g = CLS.get(name)
    if not g:
        return vals, '자료 없음', '실측 자료에 없는 병해충'
    if g['grade'] == '+':
        v = '맞음' if mx < 5 else '조금 다름' if mx < 15 else '다름'
        return vals, v, ('실측처럼 피해가 작음' if v == '맞음' else f'실측에선 약한 병인데 게임에서 수확의 최대 {mx:.0f}%를 잃음')
    v = '맞음' if mx >= 1 else '조금 다름'
    return vals, v, ('실측처럼 피해가 생김' if v == '맞음' else '실측에선 흔한 병인데 게임에서는 거의 피해가 없음')


PEST_NAMES = list(CLS) + sorted({n for (_, n), v in LOSS.items() if v >= 1 and n not in CLS})

# ═════════════ ① 수확량 ═════════════
s1 = Sheet('①수확량', '① 수확량: 관리에 따른 차이 (게임 vs 실제 농가)', [13, 11, 11, 11, 14, 14, 12, 50])
basic_v = {c: RULE_RATIO[2](ratio(c), FARM) for c in COMBOS}
order_ok = [c for c in COMBOS if find(c, '최선')['finalPct'] > find(c, '기본')['finalPct'] > find(c, '반대로')['finalPct']]
concl = [f"실제 농가는 소득 하위 20%가 상위 20%의 {FARM:.0f}%를 거둡니다. 게임에서 기본 관리가 최선의 몇 %를 거두는지 비교했습니다.",
         f"비슷한 판: {', '.join(c for c in COMBOS if basic_v[c] == '맞음') or '없음'}."]
for c in COMBOS:
    if basic_v[c] != '맞음':
        concl.append(f"{c} ({ratio(c):.0f}%): {ratio_reason(c)}.")
concl.append(f"잘할수록 더 많이 거두는 순서(최선 > 기본 > 반대로)는 {len(order_ok)}/4판에서 맞음.")
s1.intro('화면과 같은 수확률(피해 없을 때 대비 %)로, 기본 관리가 최선 관리의 몇 %를 거두는지가 실제 농가의 "못한 농가 ÷ 잘한 농가" 비율과 비슷한지.', '\n'.join(concl))

s1.section('한눈에 보기: 기본 관리 ÷ 최선 관리 (실제 농가 52%)')
rows = [[c, ratio(c) / 100, FARM / 100] for c in COMBOS]
f, l = s1.table(['온실·작형', '게임 기본 ÷ 최선', '실제 하위 ÷ 상위'], rows, align='lrr', fmt={2: '0%', 3: '0%'})
bar = BarChart()
bar.type = 'col'
bar.add_data(Reference(s1.ws, min_col=2, max_col=3, min_row=f - 1, max_row=l), titles_from_data=True)
bar.set_categories(Reference(s1.ws, min_col=1, min_row=f, max_row=l))
style_chart(bar, '기본 관리가 최선의 몇 %를 거두나', w=20, h=7.5)
bar.y_axis.number_format = '0%'
bar.y_axis.scaling.min = 0
bar.y_axis.scaling.max = 1
s1.chart(bar, 16)

s1.section('전체 결과')
head = s1.row
rows = []
for i, c in enumerate(COMBOS):
    r = head + 1 + i
    b, best, w = find(c, '기본'), find(c, '최선'), find(c, '반대로')
    rows.append([c, b['finalPct'] / 100, best['finalPct'] / 100, w['finalPct'] / 100, f'=B{r}/C{r}', FARM / 100,
                 RULE_RATIO[1].format(v=f'E{r}', ref=f'F{r}'), ratio_reason(c)])
s1.table(['온실·작형', '기본 수확률', '최선 수확률', '반대로 수확률', '기본 ÷ 최선', '실제 하위 ÷ 상위', '판단', '이유'],
         rows, align='lccccccl', fmt={2: '0%', 3: '0%', 4: '0%', 5: '0%', 6: '0%'}, verdict_col=7)
s1.para('수확률 = 화면과 같은 값(피해 없을 때 대비) = 생육 수확률 × (1 − 병해충으로 잃은 몫).  기본 = 물·곁순만(실제 농부 관리), 최선 = 주마다 카드 조합을 모두 시험한 가장 좋은 선택, 반대로 = 일부러 날씨와 반대로.',
        font=F_SUB, span=8)
s1.para('판단 기준: ' + RULE_RATIO[0] + '.  실제 비율 — ' + REAL['yield']['farm_note'], font=F_SUB, span=8)
s1.para('kg으로 비교하지 않는 이유: 게임 kg은 열매 수(5개)·무게(200g) 설정값에서 나오는 값이라 근거가 없고 화면에도 보이지 않음(생육 로직 설명서 6.1). 비율은 이 설정값이 나눗셈에서 지워짐.',
        font=F_SUB, span=8)

s1.section('계산 과정: 수확률 = 생육 수확률 × (1 − 병해충으로 잃은 몫)')
calc_first = s1.row + 1
rows = []
for i, y in enumerate(sorted([y for y in R['yield'] if y['plan'] in ('기본', '최선', '반대로')], key=lambda y: (COMBOS.index(y['combo']), ['기본', '최선', '반대로'].index(y['plan'])))):
    r = calc_first + i
    rows.append([y['combo'], y['plan'], y['growthPct'] / 100, y['pestLossPct'] / 100, f'=C{r}*(1-D{r})'])
s1.table(['온실·작형', '관리', '생육 수확률', '병해충으로 잃은 몫', '수확률'], rows, align='lcccc', fmt={3: '0%', 4: '0%', 5: '0%'})

s1.section('최선 관리는 이렇게 골랐어요 (주마다 카드 조합을 모두 시험해 가장 좋은 것)')
rows = []
for c in COMBOS:
    weeks = []
    for part in (find(c, '최선').get('bestCards') or '').split(' '):
        if ':' in part:
            w, cards = part.split(':')
            weeks.append(f"{w}주 " + '·'.join(CARD.get(x, x) for x in cards.split('+') if x and x != '-'))
    rows.append([c, '   '.join(weeks)])
s1.table(['온실·작형', '주마다 고른 카드'], rows, merge_last=8)
s1.finish()

# ═════════════ ② 위기 피해 ═════════════
s2 = Sheet('②위기피해', '② 위기 피해: 위기 주 대응에 따른 차이', [13, 21, 16, 16, 13, 48])
kinds = {}
for c in R['crisis']:
    k = kinds.setdefault(c['kind'], {'n': 0, 'loss': [], 'gain': []})
    k['n'] += 1
    k['loss'].append(c['noEvent'] - c['none'])
    k['gain'].append(c['good'] - c['none'])
rows, kv = [], {}
for kind, k in kinds.items():
    loss, gain = sum(k['loss']) / k['n'], sum(k['gain']) / k['n']
    v = '다름' if loss < 0.05 and gain < 0.05 else '조금 다름' if gain < 0.5 else '맞음'
    kv[kind] = v
    why = ('위기가 와도 수확이 줄지 않음 → 이 위기가 수확량 계산에 들어가지 않음 (생육 쪽 확인)' if v == '다름'
           else '대응하면 조금 되찾지만 효과가 작음' if v == '조금 다름' else '대응 여부에 따라 수확이 달라짐')
    rows.append([KIND.get(kind, kind), k['n'], round(loss, 1), round(gain, 1), v, why])
p0 = R['paper'][0] if R['paper'] else None
paper_v = None
if p0:
    d = abs(p0['coldChange'] - REAL['crisis_paper']['cold'])
    paper_v = '맞음' if d <= 10 else '조금 다름' if d <= 20 else '다름'
concl = []
dead = [KIND.get(k, k) for k, v in kv.items() if v == '다름']
if dead:
    concl.append(f"{', '.join(dead)} 위기는 대응하지 않아도 수확이 거의 줄지 않음 → 수확량 계산에 이 위기가 반영되지 않음.")
alive = [KIND.get(k, k) for k, v in kv.items() if v != '다름']
if alive:
    concl.append(f"{', '.join(alive)} 위기는 대응하면 수확이 늘지만 차이가 작음 (평균 몇 %p).")
if p0:
    concl.append(f"논문의 정식 초기 저온(수확 {REAL['crisis_paper']['cold']:.0f}%)을 게임에 넣어도 수확 변화가 {p0['coldChange']:+.1f}%라 크게 다름.")
s2.intro('위기(폭염·저온·흐린 날)가 온 주에 대응을 안 했을 때와 추천대로 했을 때의 최종 수확률 차이, 그리고 국내 실험 논문과의 비교. 나머지 주는 기본 관리로 고정.',
         '\n'.join(concl))
s2.section('위기 종류별 요약')
s2.table(['위기', '횟수 (4판 합)', '대응 안 하면 잃는 수확 (평균)', '추천 대응으로 되찾는 수확 (평균)', '판단', '해석'], rows,
         align='lcccc' + 'l', fmt={3: '0.0"%p"', 4: '0.0"%p"'}, verdict_col=5)

s2.section('국내 실험 논문과 비교 (정식 초기 26일 저온·흐림)')
rows = []
for i, p in enumerate(R['paper']):
    r = s2.row + 1 + i
    rows.append([p['combo'], p['coldChange'] / 100, REAL['crisis_paper']['cold'] / 100, p['darkChange'] / 100,
                 REAL['crisis_paper']['cold_dark'] / 100, f'=IF(ABS(B{r}-C{r})<=0.1,"맞음",IF(ABS(B{r}-C{r})<=0.2,"조금 다름","다름"))'])
s2.table(['온실·작형', '게임: 저온', '논문: 저온', '게임: 저온+흐림', '논문: 저온+흐림', '판단 (저온)'], rows, align='lccccc',
         fmt={2: SIGNED, 3: SIGNED, 4: SIGNED, 5: SIGNED}, verdict_col=6)
s2.para('판단 기준: 게임과 논문의 수확 변화 차이가 10%p 안 = 맞음, 20%p 안 = 조금 다름.  논문 조건: ' + REAL['crisis_paper']['note'], font=F_SUB)
s2.para('출처: ' + REAL['crisis_paper']['source'] + '.  폭염·고습 피해 국내 실측은 아직 못 찾음.', font=F_SUB)

s2.section('위기마다 자세히 (최종 수확률)')
rows = [[c['combo'], f"{c['week']}주 · {c['title']}", c['none'] / 100, c['good'] / 100, c['noEvent'] / 100, c['goodLabel']] for c in R['crisis']]
s2.table(['온실·작형', '위기', '대응 안 함', '추천 대응', '위기가 없었다면', '추천 대응 이름'], rows, align='llccc' + 'l',
         fmt={3: '0.0%', 4: '0.0%', 5: '0.0%'})
s2.finish()

# ═════════════ ③ 병해충 ═════════════
s3 = Sheet('③병해충', '③ 병해충: 게임 피해 vs 무농약 하우스 실측', [15, 17, 11, 11, 11, 11, 12, 46])
rows, bad, quiet = [], [], []
for n in PEST_NAMES:
    vals, v, why = pest_verdict(n)
    g = CLS.get(n)
    if v == '다름' and g:
        bad.append(f'{n}(최대 {max(vals):.0f}%)')
    if v == '조금 다름' and g and g['grade'] != '+':
        quiet.append(n)
    rows.append([n, f"{g['grade']}  ({g['meaning']})" if g else '-'] + [x / 100 for x in vals] + [v, why])
concl = []
if bad:
    concl.append(f"실측에서 약한 병(발병 5% 미만)인데 게임 피해가 너무 큼: {', '.join(bad)} → 피해 크기를 줄여야 함 (주로 단동).")
if quiet:
    concl.append(f"실측에선 흔한데 게임에서 거의 안 생김: {', '.join(quiet)} → 발생 조건 확인.")
concl.append('연동 온실은 피해가 작고, 단동 온실은 밤 습도가 높아 곰팡이병·역병이 2~5주 차에 모두 시작됨 (아래 그래프).')
s3.intro('약을 치지 않는 기본 관리에서 병해충마다 잃는 수확이, 약을 치지 않은 실제 하우스(전북 무농약 조사)의 발생 정도와 비슷한지.',
         '\n'.join(concl))
s3.section('병해충별 비교 (칸 안 숫자 = 게임에서 그 병해충 때문에 잃은 수확)')
s3.table(['병해충', '실측 발생 정도', '단동 봄', '단동 가을', '연동 봄', '연동 가을', '판단', '해석'], rows, align='lcccccc' + 'l',
         fmt={3: '0%', 4: '0%', 5: '0%', 6: '0%'}, verdict_col=7)
s3.para('판단 기준: 실측 "+"(발병 5% 미만) 병은 게임 손실 5% 미만 = 맞음, 15% 미만 = 조금 다름 / 실측 "+++"(10% 초과) 병은 게임에서도 피해가 생기면 맞음. '
        '단위가 달라(발병률 vs 수확 손실) 크기의 감만 봄.', font=F_SUB)

s3.section('주별 잎 피해율 (기본 관리)')
maxw = max(len(p['weekly']) for p in R['pest'])
series = [(p['combo'], [w['leafPct'] for w in p['weekly']]) for p in R['pest']]
if MINE:
    series.append((f"내 판 ({MINE['combo']})", [w['leafPct'] for w in MINE['weeks']]))
chart_row = s3.row
s3.row += 18
s3.para('그래프 자료', font=F_BOLD)
rows = [[f'{w + 1}주'] + [(v[w] / 100 if w < len(v) else None) for _, v in series] for w in range(maxw)]
f, l = s3.table(['주'] + [n for n, _ in series], rows, align='c' * (1 + len(series)), fmt={k: '0%' for k in range(2, 2 + len(series))})
lc = LineChart()
lc.add_data(Reference(s3.ws, min_col=2, max_col=1 + len(series), min_row=f - 1, max_row=l), titles_from_data=True)
lc.set_categories(Reference(s3.ws, min_col=1, min_row=f, max_row=l))
style_chart(lc, '주별 잎 피해율 (기본 관리, %)', w=22, h=8.5)
lc.y_axis.number_format = '0%'
lc.y_axis.scaling.min = 0
lc.y_axis.scaling.max = 1
for sr in lc.series:
    sr.smooth = False
    sr.graphicalProperties.line.width = 28000
s3.ws.add_chart(lc, f'A{chart_row}')

s3.section('처음 피해가 생긴 날 (정식 뒤 며칠째, 손실 1% 이상만)')
rows = []
for p in R['pest']:
    ds = sorted([d for d in p['firstDays'] if d.get('lossPct', 0) >= 1], key=lambda d: d['day'])
    rows.append([p['combo'], '   '.join(f"{d['name']} {d['day']}일" for d in ds) or '없음'])
s3.table(['온실·작형', '병해충과 날'], rows, merge_last=8)
s3.section('참고: 무농약 하우스 잎곰팡이병 발병엽률 (실측)')
s3.table(['조사 달', '발병엽률'], [[m['month'], m['pct'] / 100] for m in REAL['pest']['leafMold_monthly_nospray']], align='cc', fmt={2: '0%'})
s3.para('출처: ' + REAL['pest']['source'], font=F_SUB)
s3.finish()

# ═════════════ ④ 상관관계 ═════════════
s4 = Sheet('④상관관계', '④ 상관관계: 우리 로직의 예측 수확량 vs 실제 농가 수확량', [12, 10, 10, 15, 15, 12, 3, 16, 13, 46])
corr_csv = f'{DIR}/상관관계_농가.csv'
farms = list(csv.DictReader(open(corr_csv, encoding='utf-8-sig'))) if os.path.exists(corr_csv) else []
s4.intro('실제 농가의 온실 환경을 우리 로직에 넣어 계산한 예측 수확량(P)이, 그 농가가 실제로 거둔 양(A)과 얼마나 같이 움직이는지. 목표: r 0.6 이상, MAPE 30% 이하.',
         f'농가 {len(farms)}곳으로 계산했습니다. 오른쪽 지표 표를 보세요.' if farms else
         '아직 농가 자료가 없어 계산 전입니다. 현장 농가 데이터를 게임 형식으로 바꾸면(다음 작업) 노란 칸이 채워지고, 지표와 그래프가 자동으로 나옵니다.')
top = s4.row
N = max(30, len(farms))
rows = []
for i in range(N):
    fm = farms[i] if i < len(farms) else {}
    num = (lambda k: float(fm[k]) if fm.get(k) not in (None, '') else None)
    r = top + 1 + i
    rows.append([fm.get('농가'), fm.get('지역'), fm.get('작형'), num('예측'), num('실제'), f'=IF(OR(D{r}="",E{r}=""),"",D{r}-E{r})'])
f, l = s4.table(['농가', '지역', '작형', '예측 P (kg/10a)', '실제 A (kg/10a)', '오차 P−A'], rows, align='lllrrr',
                fmt={4: '#,##0', 5: '#,##0', 6: '#,##0'}, input_cols=(4, 5))
P, A = f'D{f}:D{l}', f'E{f}:E{l}'
n_ref = f'I{top + 1}'
stats = [
    ('농가 수 n', f'=COUNTIFS({P},"<>",{A},"<>")', '#,##0', '예측·실제가 모두 있는 농가'),
    ('상관계수 r', f'=IF({n_ref}<3,"",CORREL({P},{A}))', '0.00', '1에 가까울수록 많이 거둔 농가를 많다고 맞힘'),
    ('결정계수 R²', f'=IF({n_ref}<3,"",RSQ({A},{P}))', '0.00', '실제 차이 중 로직이 설명하는 비율'),
    ('기울기 b', f'=IF({n_ref}<3,"",SLOPE({A},{P}))', '0.00', '회귀선 A = a + b·P. 1에 가까우면 크기도 맞음'),
    ('절편 a', f'=IF({n_ref}<3,"",INTERCEPT({A},{P}))', '#,##0', '0에 가까울수록 좋음'),
    ('RMSE', f'=IF({n_ref}<1,"",SQRT(SUMPRODUCT(({P}<>"")*({A}<>""),({P}-{A})^2)/{n_ref}))', '#,##0" kg"', '평균 몇 kg/10a 빗나가나'),
    ('MAPE', f'=IF({n_ref}<1,"",SUMPRODUCT(({P}<>"")*({A}<>""),ABS({P}-{A})/IF({A}="",1,{A}))/{n_ref})', '0%', '평균 몇 % 빗나가나'),
    ('판단', f'=IF({n_ref}<3,"자료 없음",IF(AND(I{top + 2}>=0.6,I{top + 7}<=0.3),"맞음",IF(OR(I{top + 2}>=0.6,I{top + 7}<=0.3),"조금 다름","다름")))',
     'General', 'r 0.6 이상이고 MAPE 30% 이하 = 맞음, 둘 중 하나만 = 조금 다름'),
]
ws4 = s4.ws
for col, h in ((8, '지표'), (9, '값'), (10, '뜻')):
    c = ws4.cell(row=top, column=col, value=h)
    c.font, c.fill, c.border = F_HEAD, FILL_HEAD, BOX
    c.alignment = Alignment(horizontal='center', vertical='center')
for k, (name, formula, nf, mean) in enumerate(stats, top + 1):
    ws4.cell(row=k, column=8, value=name).font = F_BOLD
    c = ws4.cell(row=k, column=9, value=formula)
    c.number_format, c.alignment = nf, Alignment(horizontal='center', vertical='center')
    ws4.cell(row=k, column=10, value=mean).alignment = Alignment(wrap_text=True, vertical='center', indent=1)
    s4.need(k, 10, 10, mean)
    for col in (8, 9, 10):
        ws4.cell(row=k, column=col).border = BOX
colour_verdicts(ws4, f'I{top + 8}')
ws4.cell(row=top + 8, column=9).font = F_BOLD
ws4[f'K{top}'] = 0
ws4[f'K{top + 1}'] = f'=MAX({P},{A},1000)'
ws4.column_dimensions['K'].hidden = True
sc = ScatterChart()
pts = Series(Reference(ws4, min_col=5, min_row=f, max_row=l), Reference(ws4, min_col=4, min_row=f, max_row=l), title='농가')
pts.marker.symbol = 'circle'
pts.marker.size = 7
pts.graphicalProperties.line.noFill = True
diag = Series(Reference(ws4, min_col=11, min_row=top, max_row=top + 1), Reference(ws4, min_col=11, min_row=top, max_row=top + 1), title='예측 = 실제')
diag.smooth = False
sc.series += [pts, diag]
style_chart(sc, '예측 P(가로) vs 실제 A(세로), kg/10a', w=17, h=9)
sc.x_axis.number_format = '#,##0'
sc.y_axis.number_format = '#,##0'
sc.visible_cells_only = False
ws4.add_chart(sc, f'H{top + 11}')
ws4[f'H{top + 30}'] = '회귀선: 그래프를 누르고 "추세선 → 선형, 수식·R² 표시"를 고르면 위 기울기·절편과 같은 값이 나옴'
ws4[f'H{top + 30}'].font = F_SUB
s4.finish()

# ═════════════ 내 판 ═════════════
gap = 0
if MINE:
    s5 = Sheet('내 판', f"내 판 검증: {MINE['combo']}", [8, 12, 40, 18, 12, 12, 30])
    b, best = find(MINE['combo'], '기본'), find(MINE['combo'], '최선')
    span = best['finalPct'] - b['finalPct']
    pos = (MINE['finalPct'] - b['finalPct']) / span if abs(span) > 1e-9 else 0
    gap = MINE['screen']['harvestPct'] - MINE['finalPct']
    where = '최선 쪽' if pos >= 0.66 else '중간' if pos >= 0.33 else '기본 쪽' if pos >= 0 else '기본보다 아래'
    concl = [f"내 선택의 최종 수확률은 {MINE['finalPct']:.0f}%로, 같은 판의 기본 관리 {b['finalPct']:.0f}%와 최선 {best['finalPct']:.0f}% 사이에서 {where}입니다"
             + (f" (기본 0 ~ 최선 1 중 {pos:.2f})." if 0 <= pos <= 1 else '.')]
    if abs(gap) >= 5:
        concl.append(f"결과 화면 수확률({MINE['screen']['harvestPct']}%)과 검증 계산({MINE['finalPct']:.0f}%)이 {abs(gap):.0f}%p 다릅니다. "
                     '게임 화면 계산이 아직 생육·병해충을 합친 계산과 같지 않기 때문 → 12/9 로직 합치기에서 맞출 부분.')
    # 잎 피해·병든 포기가 다 0에 가까우면 "반영 안 됨"으로 오해하기 쉬워서 이유를 적음 (12-09)
    leaf_max = max((x['leafPct'] for x in MINE['weeks']), default=0)
    plant_max = max((x['plantPct'] for x in MINE['weeks']), default=0)
    basic_leaf = max((w['leafPct'] for p in R['pest'] if p['combo'] == MINE['combo'] for w in p['weekly']), default=0)
    if leaf_max < 1 and plant_max < 1:
        concl.append(f"잎 피해(최대 {leaf_max:.1f}%)·병든 포기(최대 {plant_max:.1f}%)가 거의 0인 것은 계산이 빠진 게 아니라, 이 판에서 병해충이 거의 안 생겼기 때문입니다 "
                     f"(같은 판 기본 관리도 잎 피해 최대 {basic_leaf:.1f}%). 병든 포기는 시들음병·궤양병처럼 포기째 상하는 병이 퍼질 때만 올라갑니다.")
    s5.intro(f"게임에서 플레이한 판(플레이 {MINE['playedAt']})의 선택을 그대로 다시 계산해, 기본·최선 관리와 실제 수확량에 비교.", '\n'.join(concl))
    s5.section('결과')
    rows = [
        ['결과 화면 수확률 · 등급', f"{MINE['screen']['harvestPct']}%  ·  {MINE['screen']['grade']}", '게임 결과 화면에 나온 값'],
        ['검증 계산 최종 수확률', pct(MINE['finalPct']), f"생육 {MINE['growthPct']:.0f}% × (1 − 병해충 {MINE['pestLossPct']:.0f}%)"],
        ['같은 판 기본 / 최선', f"{pct(b['finalPct'])} / {pct(best['finalPct'])}", '기본 = 물·곁순만, 최선 = 카드 조합을 모두 시험한 가장 좋은 선택'],
        ['최선 대비 내 수확', pct(MINE['finalPct'] / best['finalPct'] * 100), f'실제 농가: 소득 하위 20%가 상위 20%의 {FARM:.0f}% (이보다 높으면 "못한 농가"보다 잘한 것)'],
        ['화면 vs 검증 계산', '맞음' if abs(gap) < 5 else '다름',
         f"결과 화면 {MINE['screen']['harvestPct']}% / 검증 계산 {MINE['finalPct']:.0f}%"
         + ('' if abs(gap) < 5 else ' → 화면 계산과 검증 계산을 12/9 로직 합치기에서 맞추기')],
    ]
    f5, l5 = s5.table(['항목', '값', '설명'], rows, align='lcl', spans=[(1, 2), (3, 3), (4, 7)])
    colour_verdicts(s5.ws, f'C{l5}')
    s5.section('주마다 고른 것과 결과')
    rows = [[f"{x['week']}주", x['date'][5:].replace('-', '/'), x['cards'], x['choice'] or '-', x['leafPct'] / 100, x['plantPct'] / 100, x['outbreaks'] or '-']
            for x in MINE['weeks']]
    s5.table(['주', '시작일', '고른 카드', '위기 선택', '잎 피해', '병든 포기', '새로 생긴 병해충'], rows, align='cclccc' + 'l', fmt={5: '0.0%', 6: '0.0%'})
    s5.finish()

# ═════════════ 기록 (실행마다 한 줄) ═════════════
log_csv = f'{DIR}/기록.csv'
basic = {y['combo']: y for y in R['yield'] if y['plan'] == '기본'}
bestp = {y['combo']: y for y in R['yield'] if y['plan'] == '최선'}
log_head = ['실행', '로직 버전'] + [f'{c} 기본 최종%' for c in COMBOS] + [f'{c} 최선 최종%' for c in COMBOS] + ['바꾼 것(손으로 적기)']
new_row = [NOW, VERSION] + [round(basic[c]['finalPct'], 1) for c in COMBOS] + [round(bestp[c]['finalPct'], 1) for c in COMBOS] + ['']
history = list(csv.reader(open(log_csv, encoding='utf-8-sig'))) if os.path.exists(log_csv) else [log_head]
if history[-1][1:-1] != [str(v) for v in new_row[1:-1]]:  # 결과가 같으면 다시 안 쌓음
    history.append([str(v) for v in new_row])
with open(log_csv, 'w', encoding='utf-8-sig', newline='') as fh:
    csv.writer(fh).writerows(history)
s6 = Sheet('기록', '검증 기록: 로직을 바꿀 때마다 한 줄씩 쌓임', [18, 30] + [9] * 8 + [36])
s6.intro('실행할 때마다 기본·최선 관리의 최종 수확률을 남겨, 로직을 고친 전후를 비교. 이 과정이 발표의 시행착오 기록이 됨.',
         '"바꾼 것" 칸은 docs/검증/기록.csv에서 직접 적으면 다음 실행에도 남습니다.')
heads = ['실행', '로직 버전'] + [f'{c}\n기본' for c in COMBOS] + [f'{c}\n최선' for c in COMBOS] + ['바꾼 것']
s6.table(heads, [[x if i < 2 or i == 10 else (float(x) / 100 if x else None) for i, x in enumerate(h)] for h in history[1:]],
         align='ll' + 'c' * 8 + 'l', fmt={k: '0.0%' for k in range(3, 11)})
s6.finish()

# ═════════════ 출처 ═════════════
s7 = Sheet('출처', '실제값 출처', [16, 58, 64])
srcs = [
    ['① 수확량 (비율)', REAL['yield']['farm_source'], REAL['yield']['farm_note']],
    ['② 위기 피해', REAL['crisis_paper']['source'], REAL['crisis_paper']['note']],
    ['③ 병해충', REAL['pest']['source'], REAL['pest']['leafMold_note']],
    ['④ 상관관계', '농촌진흥청_스마트팜 현장 농가 데이터 (공공데이터포털 15108734)', '환경 1시간 간격, 생산(출하량 kg·판매금액), 재배정보. 원본: 01_데이터조사\\현장농가_원본'],
]
s7.table(['항목', '자료', '내용'], srcs)
s7.para('실제값을 고치려면 docs/검증/실제값.json을 고친 뒤 다시 만들기.', font=F_SUB)
s7.finish()

# ═════════════ 요약 (맨 앞) ═════════════
s0 = Sheet('로직통합 요약', '로직통합 요약: 4조합 전체 검증 결과', [22, 30, 34, 12, 48])
rows = []
for c in COMBOS:
    v = basic_v[c]
    rows.append([f'① 수확량 · {c}', f'실제 농가 하위÷상위 ({FARM:.0f}%)', f"게임 기본÷최선 {ratio(c):.0f}%", v,
                 ratio_reason(c) if v != '맞음' else '-'])
rows.append(['① 관리에 따른 순서', '최선 > 기본 > 반대로', f'{len(order_ok)}/4판에서 순서가 맞음', '맞음' if len(order_ok) == 4 else '조금 다름',
             '-' if len(order_ok) == 4 else '순서가 틀린 판 확인'])
for kind, v in kv.items():
    k = kinds[kind]
    rows.append([f'② 위기 · {KIND.get(kind, kind)}', '대응 여부에 따른 수확 차이', f"대응하면 평균 {sum(k['gain']) / k['n']:+.1f}%p", v,
                 '수확량 계산에 이 위기가 반영되지 않음 (생육 쪽)' if v == '다름' else '효과가 작음' if v == '조금 다름' else '-'])
if p0:
    rows.append(['② 위기 · 논문 저온', f"국내 실험 논문 (수확 {REAL['crisis_paper']['cold']:.0f}%)", f"게임 {p0['coldChange']:+.1f}%", paper_v,
                 '저온이 수확량에 거의 반영되지 않음 (생육 쪽)' if paper_v != '맞음' else '-'])
good3 = []
for n in PEST_NAMES:
    g = CLS.get(n)
    if not g:
        continue
    vals, v, _ = pest_verdict(n)
    if v == '맞음':
        good3.append(n)
        continue
    rows.append([f'③ 병해충 · {n}', f"무농약 실측 {g['grade']} ({g['meaning']})", f'게임에서 수확 최대 {max(vals):.0f}% 손실', v,
                 '피해 크기 줄이기 (병해충 쪽)' if g['grade'] == '+' else '발생 조건 확인 (병해충 쪽)'])
if good3:
    rows.append(['③ 병해충 · 나머지', '무농약 실측', ', '.join(good3), '맞음', '-'])
rows.append(['④ 상관관계', '실제 농가별 수확량', f'농가 {len(farms)}곳' if farms else '농가 자료 준비 중',
             f"='④상관관계'!I{top + 8}" if farms else '자료 없음', '-' if farms else '현장 농가 데이터를 게임 형식으로 바꾸기 (다음 작업)'])
cnt = {k: sum(1 for r in rows if r[3] == k) for k in VERDICT}
big = []
gap_hi = [c for c in COMBOS if basic_v[c] != '맞음' and ratio(c) > FARM]
gap_lo = [c for c in COMBOS if basic_v[c] != '맞음' and ratio(c) < FARM]
if gap_lo:
    big.append(f"{'·'.join(gap_lo)} 기본 관리 손해가 실제 농가 차이보다 큼")
if gap_hi:
    big.append(f"{'·'.join(gap_hi)} 관리를 잘해도 기본과 차이가 실제보다 작음")
if dead:
    big.append(f"{'·'.join(dead)} 위기가 수확량에 반영되지 않음")
s0.intro('내 판과 상관없이 4조합(단동·연동 × 봄·가을) 전체로 게임 로직을 점검한 결과. 게임 결과를 실제 농가 간 수확 차이(비율), 국내 실험 논문, 무농약 하우스 조사와 비교한 결과. 판단은 맞음(초록) / 조금 다름(노랑) / 다름(빨강) / 자료 없음(회색).',
         f"맞음 {cnt['맞음']}  ·  조금 다름 {cnt['조금 다름']}  ·  다름 {cnt['다름']}  ·  자료 없음 {cnt['자료 없음']}"
         + ('\n가장 큰 문제: ' + ', '.join(big) + '.' if big else ''))
s0.table(['항목', '무엇과 비교했나', '결과', '판단', '원인 · 다음 할 일'], rows, align='lllcl', verdict_col=4)
s0.para('시트 안내: 내 판(버튼으로 연 판) · 로직통합 요약 · ①수확량 · ②위기피해 · ③병해충 · ④상관관계 · 기록 · 출처.  시트마다 맨 위에 결론이 있습니다.', font=F_SUB)
s0.para('다시 만들기: 게임 결과 화면(웹)의 [검증 엑셀 열기], 또는 npm run validate:all', font=F_SUB)
s0.finish()

order = (['내 판'] if MINE else []) + ['로직통합 요약'] + ['①수확량', '②위기피해', '③병해충', '④상관관계', '기록', '출처']
wb._sheets = [wb[n] for n in order]
wb.active = 0

out = f'{DIR}/팜로그_로직검증.xlsx'
wb.save(out)
print('저장:', out, '· 기록', len(history) - 1, '줄')
