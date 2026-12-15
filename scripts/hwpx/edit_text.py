# 한글(.hwpx)·Word(.docx) 문서의 글자만 바꾸기 (표·글꼴·쪽 모양은 그대로)
# 실행: python scripts/hwpx/edit_text.py <원본> <새 파일> <바꿀 목록 .py>
#   바꿀 목록 모듈: EDITS = [(찾을 글, 바꿀 글), ...]  — 찾을 글은 문서 안에서 한 번만 나와야 함
#   새 문단: ('before'|'after', 기준 글, 새 글[, 모양 글]) — 기준 글이 든 문단 앞/뒤에 새 문단을 넣음.
#   새 표 줄(hwpx만): ('row_after', 기준 글, '칸1|칸2|…') — 기준 글이 든 표 줄을 복사해 바로 아래에 넣음
#   표 줄 바꾸기(hwpx만): ('row_set', 기준 글, '칸1|칸2|…') — 기준 글이 든 표 줄의 칸 글을 모두 바꿈 (모양은 그대로)
#            모양은 '모양 글'이 든 문단(없으면 기준 문단)을 복사해 따르고 글만 바꿈. 새 글의 '|'는 조각 나눔(굵은 앞머리 등)
# 한 문장이 여러 조각(run)으로 나뉘어 있어도 찾음. 바꾼 글은 첫 조각의 글꼴을 따름. 문단을 넘는 찾기는 하지 않음
# 못 찾거나 두 번 이상 나오면 그 줄을 알려 주고, 하나라도 실패하면 파일을 만들지 않음
import sys, re, importlib.util
from xml.sax.saxutils import escape
sys.path.insert(0, __file__.rsplit('\\', 1)[0].rsplit('/', 1)[0])
from hwpxlib import read_hwpx, write_hwpx

UNESC = [('&lt;', '<'), ('&gt;', '>'), ('&quot;', '"'), ('&apos;', "'"), ('&amp;', '&')]


def unescape(s):
    for a, b in UNESC:
        s = s.replace(a, b)
    return s


def text_nodes(xml, tag):
    # <tag ...>글</tag> (안에 다른 태그가 없는 것만)
    return [m for m in re.finditer(rf'<{tag}(\s[^>]*)?>([^<]*)</{tag}>', xml)]


def apply(xml, old, new, tag, para_end):
    nodes = text_nodes(xml, tag)
    texts = [unescape(m.group(2)) for m in nodes]
    joined = ''.join(texts)
    hits = [m.start() for m in re.finditer(re.escape(old), joined)]
    if len(hits) != 1:
        return xml, len(hits)
    start, end = hits[0], hits[0] + len(old)
    pos, spans = 0, []
    for i, t in enumerate(texts):
        a, b = pos, pos + len(t)
        # 빈 조각은 찾은 글 안쪽에 있을 때만 (바로 앞 문단 끝의 빈 조각을 잡으면 '문단을 넘음'이 됨)
        if b > start and a < end or (a == b and start < a < end):
            spans.append((i, max(start, a) - a, min(end, b) - a))
        pos = b
    first, last = spans[0][0], spans[-1][0]
    if para_end in xml[nodes[first].end():nodes[last].start()]:
        return xml, -1  # 문단을 넘음
    out, prev = [], 0
    for k, (i, s0, s1) in enumerate(spans):
        m = nodes[i]
        t = texts[i]
        nt = t[:s0] + (new if k == 0 else '') + t[s1:]
        attrs = m.group(1) or ''
        if tag == 'w:t' and 'xml:space' not in attrs:
            attrs += ' xml:space="preserve"'
        out.append(xml[prev:m.start()])
        out.append(f'<{tag}{attrs}>{escape(nt)}</{tag}>')
        prev = m.end()
    out.append(xml[prev:])
    return ''.join(out), 1


def para_range(xml, at, tag, para_end):
    open_tag = '<w:p' if tag == 'w:t' else '<hp:p'
    ps = max(xml.rfind(open_tag + ' ', 0, at), xml.rfind(open_tag + '>', 0, at))
    pe = xml.find(para_end, at) + len(para_end)
    return ps, pe


def find_once(xml, text, tag):
    nodes = text_nodes(xml, tag)
    joined, starts, pos = '', [], 0
    for m in nodes:
        t = unescape(m.group(2))
        starts.append(pos)
        pos += len(t)
        joined += t
    hits = [m.start() for m in re.finditer(re.escape(text), joined)]
    if len(hits) != 1:
        return None, len(hits)
    k = max(i for i, st in enumerate(starts) if st <= hits[0])
    return nodes[k].start(), 1


def insert_para(xml, where, anchor, new, tag, para_end, style=None):
    at, n = find_once(xml, anchor, tag)
    if at is None:
        return xml, n
    ps, pe = para_range(xml, at, tag, para_end)
    if style:
        sat, n = find_once(xml, style, tag)
        if sat is None:
            return xml, n
        sps, spe = para_range(xml, sat, tag, para_end)
        para = xml[sps:spe]
    else:
        para = xml[ps:pe]
    para = re.sub(r'<hp:linesegarray>.*?</hp:linesegarray>', '', para, flags=re.S)
    # 새 글을 '|'로 나누면 조각마다 차례로 넣음 (예: '적심:| 5화방…' → 굵은 앞머리 + 본문)
    parts = new.split('|')
    idx = [0]
    def fill(m):
        attrs = m.group(1) or ''
        if tag == 'w:t' and 'xml:space' not in attrs:
            attrs += ' xml:space="preserve"'
        t = escape(parts[idx[0]]) if idx[0] < len(parts) else ''
        idx[0] += 1
        return f'<{tag}{attrs}>{t}</{tag}>'
    clone = re.sub(rf'<{tag}(\s[^>]*)?>([^<]*)</{tag}>', fill, para)
    return (xml[:ps] + clone + xml[ps:] if where == 'before' else xml[:pe] + clone + xml[pe:]), 1


def insert_row(xml, anchor, new):
    at, n = find_once(xml, anchor, 'hp:t')
    if at is None:
        return xml, n
    rs = xml.rfind('<hp:tr>', 0, at)
    re_ = xml.find('</hp:tr>', at) + len('</hp:tr>')
    row = xml[rs:re_]
    if row.count('<hp:tr>') != 1:
        return xml, -1  # 표 안의 표
    row = re.sub(r'<hp:linesegarray>.*?</hp:linesegarray>', '', row, flags=re.S)
    cells = new.split('|')
    out, ci = [], 0
    for cm in re.finditer(r'<hp:tc\b.*?</hp:tc>', row, flags=re.S):
        cell = cm.group(0)
        first = [True]
        def fill(m, text=cells[ci] if ci < len(cells) else ''):
            t = escape(text) if first[0] else ''
            first[0] = False
            return f'<hp:t{m.group(1) or ""}>{t}</hp:t>'
        cell = re.sub(r'<hp:t(\s[^>]*)?>([^<]*)</hp:t>', fill, cell)
        cell = re.sub(r'(<hp:cellAddr [^>]*rowAddr=")(\d+)', lambda m: m.group(1) + str(int(m.group(2)) + 1), cell)
        out.append(cell)
        ci += 1
    new_row = '<hp:tr>' + ''.join(out) + '</hp:tr>'
    # 아래 줄들의 rowAddr +1, 표의 rowCnt +1
    ts = xml.rfind('<hp:tbl ', 0, rs)
    te = xml.find('</hp:tbl>', re_)
    tail = re.sub(r'(<hp:cellAddr [^>]*rowAddr=")(\d+)', lambda m: m.group(1) + str(int(m.group(2)) + 1), xml[re_:te])
    head = re.sub(r'rowCnt="(\d+)"', lambda m: f'rowCnt="{int(m.group(1)) + 1}"', xml[ts:rs], count=1)
    return xml[:ts] + head + xml[rs:re_] + new_row + tail + xml[te:], 1


def set_row(xml, anchor, new):
    at, n = find_once(xml, anchor, 'hp:t')
    if at is None:
        return xml, n
    rs = xml.rfind('<hp:tr>', 0, at)
    re_ = xml.find('</hp:tr>', at) + len('</hp:tr>')
    row = xml[rs:re_]
    if row.count('<hp:tr>') != 1:
        return xml, -1  # 표 안의 표
    cells = new.split('|')
    out, prev, ci = [], 0, 0
    for cm in re.finditer(r'<hp:tc\b.*?</hp:tc>', row, flags=re.S):
        cell = cm.group(0)
        first = [True]
        def fill(m, text=cells[ci] if ci < len(cells) else ''):
            t = escape(text) if first[0] else ''
            first[0] = False
            return f'<hp:t{m.group(1) or ""}>{t}</hp:t>'
        out.append(row[prev:cm.start()])
        out.append(re.sub(r'<hp:t(\s[^>]*)?>([^<]*)</hp:t>', fill, cell))
        prev = cm.end()
        ci += 1
    out.append(row[prev:])
    return xml[:rs] + ''.join(out) + xml[re_:], 1


def main():
    src, dst, mod_path = sys.argv[1:4]
    spec = importlib.util.spec_from_file_location('edits', mod_path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    items = read_hwpx(src)
    docx = src.lower().endswith('.docx')
    tag, para_end = ('w:t', '</w:p>') if docx else ('hp:t', '</hp:p>')
    targets = [i for i, (info, _) in enumerate(items)
               if (info.filename == 'word/document.xml' if docx else re.match(r'Contents/section\d+\.xml', info.filename))]
    xmls = {i: items[i][1].decode('utf-8') for i in targets}
    failed = 0
    for edit in mod.EDITS:
        old = edit[1] if len(edit) >= 3 else edit[0]
        done = False
        for i in targets:
            if edit[0] == 'row_after':
                x, n = insert_row(xmls[i], edit[1], edit[2])
            elif edit[0] == 'row_set':
                x, n = set_row(xmls[i], edit[1], edit[2])
            elif len(edit) >= 3:
                x, n = insert_para(xmls[i], edit[0], edit[1], edit[2], tag, para_end, edit[3] if len(edit) > 3 else None)
            else:
                x, n = apply(xmls[i], edit[0], edit[1], tag, para_end)
            if n == 1:
                xmls[i] = x
                done = True
                break
            if n > 1 or n == -1:
                print(f'✗ {"여러 번 나옴" if n > 1 else "문단을 넘음"}: {old[:50]}')
                failed += 1
                done = True
                break
        else:
            pass
        if not done:
            print(f'✗ 못 찾음: {old[:50]}')
            failed += 1
    if failed:
        print(f'{failed}개 실패 → 파일을 만들지 않음')
        sys.exit(1)
    if not docx:
        # 한글이 저장해 둔 줄 배치(linesegarray)는 글자 위치로 줄을 기억함. 글이 짧아지면 줄 위치가 글 길이를 넘어
        # 한글이 "손상된 파일"로 열지 못함(12-10 앱아키텍처 v0.4). 지우면 한글이 열 때 줄을 다시 계산함
        for i in targets:
            xmls[i] = re.sub(r'<hp:linesegarray>.*?</hp:linesegarray>', '', xmls[i], flags=re.S)
    out = [(info, xmls[i].encode('utf-8') if i in xmls else data) for i, (info, data) in enumerate(items)]
    write_hwpx(dst, out)
    print(f'ok {len(mod.EDITS)}개 바꿈 → {dst}')


if __name__ == '__main__':
    main()
