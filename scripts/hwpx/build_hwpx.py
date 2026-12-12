# 팀 문서 hwpx 만들기: 템플릿 hwpx의 표지·꼬리말·스타일(header.xml)을 그대로 쓰고 본문만 내용 파일로 새로 만듦
# 실행 (저장소 맨 위 폴더에서):
#   python scripts/hwpx/build_hwpx.py <템플릿.hwpx> <만들 파일.hwpx> <내용 모듈 이름>
#   예) python scripts/hwpx/build_hwpx.py docs/로직합치기분석/팜로그_생육병해충_합치기분석_v0.3.hwpx docs/앱아키텍처/팜로그_앱아키텍처_v0.1.hwpx arch_content
# 템플릿은 표지 4줄(제목·부제·설명·버전)이 있는 팀 문서(로직합치기분석 등)를 씀. 만든 뒤 npm run docs로 md 사본을 다시 만듦.
# 내용 모듈(*_content.py): TITLE, SUBTITLE, LINE, VERSION, FOOTER, DOC_TITLE, BLOCKS
#   BLOCKS 종류: ('h1', 제목[, 새 쪽]) ('h2', 제목) ('p', 글) ('bullets', [글]) ('green'|'yellow', [글]) ('code', [줄])
#                ('table', [열 너비 비율], [머리글], [[칸]], 굵게 할 줄 번호들)   글 안의 **굵게** 표기 가능
#                ('flow', [(단계, 내용)]) 단계 상자를 ↓로 이음 / ('box', 제목, [줄]) 테두리 글 상자
#                'code'(회색 배경 고정폭 글꼴)는 한글에서 줄이 어긋나 보이니 흐름은 'flow'를 씀
# Python 기본 기능만 씀. 한글 프로그램에서 열어 모양을 꼭 확인할 것.
import sys, re, random
from xml.sax.saxutils import escape
sys.path.insert(0, __file__.rsplit('\\', 1)[0].rsplit('/', 1)[0])
from hwpxlib import read_hwpx, write_hwpx
import importlib
_c = importlib.import_module(sys.argv[3])
TITLE, SUBTITLE, LINE, VERSION, FOOTER, DOC_TITLE, BLOCKS = (_c.TITLE, _c.SUBTITLE, _c.LINE, _c.VERSION, _c.FOOTER, _c.DOC_TITLE, _c.BLOCKS)

TEMPLATE, DST = sys.argv[1], sys.argv[2]
TABLE_WIDTH = 48190

# 원본 스타일 번호 (header.xml)
P_BODY, P_TABLE, P_CELL = 7, 8, 6
P_GREEN, P_YELLOW, P_BULLET, P_CODE, P_CODE_LAST = 9, 10, 11, 12, 13
C_NORMAL, C_BOLD, C_H1, C_H2, C_CELL_HEAD, C_CELL, C_CODE = 0, 9, 2, 3, 16, 17, 18
BF_TABLE, BF_HEAD, BF_CELL = 2, 3, 4


def pid():
    return str(random.randint(10 ** 9, 4 * 10 ** 9))


def runs_xml(runs, normal=C_NORMAL, bold=C_BOLD):
    """runs: 문자열이면 '**굵게**' 표기를 나눔"""
    if isinstance(runs, str):
        parts = re.split(r'\*\*(.+?)\*\*', runs)
        runs = [(t, i % 2 == 1) for i, t in enumerate(parts) if t]
    xml = ''.join(f'<hp:run charPrIDRef="{bold if b else normal}"><hp:t>{escape(t)}</hp:t></hp:run>' for t, b in runs)
    # 빈 글(빈 표 칸 등)도 run 하나는 있어야 함 — run 없는 문단이 있으면 한글이 "손상된 파일"로 열지 못함
    return xml or f'<hp:run charPrIDRef="{normal}"><hp:t/></hp:run>'


def para(ppr, runs, style=0, normal=C_NORMAL, bold=C_BOLD, page_break=False):
    return (f'<hp:p id="{pid()}" paraPrIDRef="{ppr}" styleIDRef="{style}" pageBreak="{1 if page_break else 0}" '
            f'columnBreak="0" merged="0">{runs_xml(runs, normal, bold)}</hp:p>')


def table(widths, header, rows, bold_rows=()):
    total = sum(widths)
    ws = [round(TABLE_WIDTH * w / total) for w in widths]
    ws[-1] += TABLE_WIDTH - sum(ws)

    def cell(text, r, c, head, bold):
        char = C_CELL_HEAD if (head or bold) else C_CELL
        lines = text.split('\n')
        ps = ''.join(f'<hp:p id="0" paraPrIDRef="{P_CELL}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">'
                     f'{runs_xml(line, normal=char, bold=C_CELL_HEAD)}</hp:p>' for line in lines)
        return (f'<hp:tc name="" header="{1 if head else 0}" hasMargin="1" protect="0" editable="0" dirty="0" '
                f'borderFillIDRef="{BF_HEAD if head else BF_CELL}"><hp:subList id="" textDirection="HORIZONTAL" '
                f'lineWrap="BREAK" vertAlign="TOP" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" '
                f'hasTextRef="0" hasNumRef="0">{ps}</hp:subList><hp:cellAddr colAddr="{c}" rowAddr="{r}"/>'
                f'<hp:cellSpan colSpan="1" rowSpan="1"/><hp:cellSz width="{ws[c]}" height="0"/>'
                f'<hp:cellMargin left="500" right="500" top="300" bottom="300"/></hp:tc>')

    all_rows = [header] + rows
    trs = ''.join('<hp:tr>' + ''.join(cell(t, r, c, r == 0, (r - 1) in bold_rows) for c, t in enumerate(row)) + '</hp:tr>'
                  for r, row in enumerate(all_rows))
    tbl = (f'<hp:tbl id="{pid()}" zOrder="1" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" '
           f'lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="{len(all_rows)}" colCnt="{len(header)}" '
           f'cellSpacing="0" borderFillIDRef="{BF_TABLE}" noAdjust="0"><hp:sz width="{TABLE_WIDTH}" widthRelTo="ABSOLUTE" '
           f'height="{2000 * len(all_rows)}" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="0" affectLSpacing="0" '
           f'flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" '
           f'horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="0" right="0" top="0" bottom="0"/>'
           f'<hp:inMargin left="540" right="540" top="0" bottom="0"/>{trs}</hp:tbl>')
    return (f'<hp:p id="{pid()}" paraPrIDRef="{P_TABLE}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">'
            f'<hp:run charPrIDRef="0">{tbl}<hp:t/></hp:run></hp:p>')


def _cell(lines, r, c, width, bf, char, ppr=P_CELL, colspan=1):
    ps = ''.join(f'<hp:p id="0" paraPrIDRef="{ppr}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">'
                 f'{runs_xml(line, normal=char, bold=C_CELL_HEAD)}</hp:p>' for line in lines)
    return (f'<hp:tc name="" header="0" hasMargin="1" protect="0" editable="0" dirty="0" '
            f'borderFillIDRef="{bf}"><hp:subList id="" textDirection="HORIZONTAL" '
            f'lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" '
            f'hasTextRef="0" hasNumRef="0">{ps}</hp:subList><hp:cellAddr colAddr="{c}" rowAddr="{r}"/>'
            f'<hp:cellSpan colSpan="{colspan}" rowSpan="1"/><hp:cellSz width="{width}" height="0"/>'
            f'<hp:cellMargin left="700" right="700" top="400" bottom="400"/></hp:tc>')


def _tbl(rows_xml, n_rows, n_cols, outline_bf):
    tbl = (f'<hp:tbl id="{pid()}" zOrder="1" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" '
           f'lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="{n_rows}" colCnt="{n_cols}" '
           f'cellSpacing="0" borderFillIDRef="{outline_bf}" noAdjust="0"><hp:sz width="{TABLE_WIDTH}" widthRelTo="ABSOLUTE" '
           f'height="{2000 * n_rows}" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="0" affectLSpacing="0" '
           f'flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" '
           f'horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="0" right="0" top="0" bottom="0"/>'
           f'<hp:inMargin left="540" right="540" top="0" bottom="0"/>{rows_xml}</hp:tbl>')
    return (f'<hp:p id="{pid()}" paraPrIDRef="{P_TABLE}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">'
            f'<hp:run charPrIDRef="0">{tbl}<hp:t/></hp:run></hp:p>')


def flow(steps):
    """흐름 상자: [(단계 이름, 내용)] → 단계마다 상자 한 줄, 사이에 ↓ (내용의 \\n은 줄바꿈)"""
    w0 = round(TABLE_WIDTH * 0.2)
    w1 = TABLE_WIDTH - w0
    rows, r = [], 0
    for i, (label, text) in enumerate(steps):
        if i:
            rows.append('<hp:tr>' + _cell(['↓'], r, 0, TABLE_WIDTH, 1, C_CELL_HEAD, ppr=14, colspan=2) + '</hp:tr>')
            r += 1
        rows.append('<hp:tr>' + _cell(label.split('\n'), r, 0, w0, BF_HEAD, C_CELL_HEAD, ppr=14)
                    + _cell(text.split('\n'), r, 1, w1, BF_CELL, C_CELL) + '</hp:tr>')
        r += 1
    return _tbl(''.join(rows), r, 2, 1)


def box(title, lines):
    """글 상자: 테두리 한 칸 안에 굵은 제목 한 줄 + 줄들"""
    return _tbl('<hp:tr>' + _cell([f'**{title}**'] + list(lines), 0, 0, TABLE_WIDTH, BF_CELL, C_CELL) + '</hp:tr>', 1, 1, BF_TABLE)


def render(blocks):
    out = []
    for b in blocks:
        kind = b[0]
        if kind == 'h1':
            out.append(para(0, [(b[1], False)], style=3, normal=C_H1, page_break=len(b) > 2 and b[2]))
        elif kind == 'h2':
            out.append(para(0, [(b[1], False)], style=4, normal=C_H2))
        elif kind == 'p':
            out.append(para(P_BODY, b[1]))
        elif kind == 'bullets':
            out.extend(para(P_BULLET, t, style=10) for t in b[1])
        elif kind in ('green', 'yellow'):
            out.extend(para(P_GREEN if kind == 'green' else P_YELLOW, t) for t in b[1])
        elif kind == 'code':
            lines = b[1]
            out.extend(para(P_CODE_LAST if i == len(lines) - 1 else P_CODE, [(l, False)], normal=C_CODE)
                       for i, l in enumerate(lines))
        elif kind == 'table':
            out.append(table(*b[1:]))
        elif kind == 'flow':
            out.append(flow(b[1]))
        elif kind == 'box':
            out.append(box(b[1], b[2]))
        else:
            raise SystemExit(f'모르는 블록: {kind}')
    return ''.join(out)


items = dict((i.filename, (i, d)) for i, d in read_hwpx(TEMPLATE))
sec = items['Contents/section0.xml'][1].decode('utf8')

# 표지 앞 4문단(구역 설정·꼬리말 포함)만 남기고 글자를 바꿈
start = sec.index('<hp:p ')
paras_end = start
for _ in range(4):
    paras_end = sec.index('</hp:p>', paras_end) + len('</hp:p>')
    # 꼬리말 안의 </hp:p> 때문에 첫 문단은 실제 끝까지 다시 찾음
head = sec[:start]
front = sec[start:]
# 최상위 문단 4개를 깊이 계산으로 자름
depth, i, cut, count = 0, 0, None, 0
for m in re.finditer(r'<hp:p |</hp:p>', front):
    if m.group(0) == '<hp:p ':
        depth += 1
    else:
        depth -= 1
        if depth == 0:
            count += 1
            if count == 4:
                cut = m.end()
                break
cover = front[:cut]
cover = re.sub(r'<hp:linesegarray>.*?</hp:linesegarray>', '', cover, flags=re.S)
# 꼬리말: 템플릿의 '팜로그 ... · ' 글자를 이 문서 것으로 바꿈
cover = re.sub(r'팜로그 [^<]*? · ', lambda m: FOOTER, cover, count=1)
texts = re.findall(r'(<hp:run charPrIDRef="(?:12|13|14|15)"><hp:t>)(.*?)(</hp:t>)', cover)
assert len(texts) == 4, texts
for (a, old, c), new in zip(texts, [TITLE, SUBTITLE, LINE, VERSION]):
    cover = cover.replace(a + old + c, a + escape(new) + c, 1)

body = render(BLOCKS)
new_sec = head + cover + body + '</hs:sec>'

hpf = items['Contents/content.hpf'][1].decode('utf8')
hpf = re.sub(r'<opf:item id="image\d+"[^>]*/>', '', hpf)
hpf = re.sub(r'<opf:item id="section[12]"[^>]*/>', '', hpf)
hpf = re.sub(r'<opf:itemref idref="section[12]"[^>]*/>', '', hpf)
hpf = re.sub(r'<opf:title>.*?</opf:title>', f'<opf:title>{escape(DOC_TITLE)}</opf:title>', hpf)

out = []
for name, (info, data) in items.items():
    if name.startswith('BinData/') or name in ('Contents/section1.xml', 'Contents/section2.xml', 'Preview/PrvImage.png'):
        continue
    if name == 'Contents/section0.xml':
        data = new_sec.encode('utf8')
    elif name == 'Contents/content.hpf':
        data = hpf.encode('utf8')
    elif name == 'Contents/header.xml':
        data = re.sub(rb'secCnt="\d+"', b'secCnt="1"', data)
    elif name == 'Preview/PrvText.txt':
        data = f'{TITLE}\r\n{SUBTITLE}\r\n{LINE}\r\n{VERSION}\r\n'.encode('utf8')
    elif name == 'META-INF/container.rdf':
        data = re.sub(rb'<rdf:Description rdf:about=""><ns0:hasPart [^>]*rdf:resource="Contents/section[12].xml"/></rdf:Description>'
                      rb'<rdf:Description rdf:about="Contents/section[12].xml">.*?</rdf:Description>', b'', data)
    out.append((info, data))
write_hwpx(DST, out)
print('ok', len(body))
