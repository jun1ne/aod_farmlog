"""
활력 → 열매 크기 확인 (12-22): 실제 농가에서 더운 작기일수록 열매가 작았는지, 게임 활력 식(src/engine/growth.ts)과 비교

  python scripts/validate/vitality-size-check.py

작기: kg-per-truss-check.py와 같은 15작기 (2022~2023, 출하·재배정보·생육 기록이 온전한 것)
실제 값
  - 화방당 수량 kg = 출하 ÷ (식부면적 × 재식밀도) ÷ 화방 수 (kg-per-truss-check.py와 같음)
  - 열매 하나 무게 g = 출하 ÷ 포기 수 ÷ 포기당 달린 열매 수
      포기당 달린 열매 = 개체·줄기마다 화방별 착과수의 최댓값을 더한 것의 중간값 (농가가 솎은 뒤 남은 열매)
  - 화방당 달린 열매 = 포기당 달린 열매 ÷ 화방 수
환경 (1.환경 온도_내부, 1시간): 기록 기간 전체에서 낮(7~19시) 30℃↑ 시간·35℃↑ 시간, 10℃↓ 시간, 적온 시간
게임 예측: 같은 온실 온도로 활력을 하루씩 계산(GROWTH_RULES 그대로: 시작 80, 적온 +0.04/h, 낮 30℃↑ −0.2/h, 35℃↑ 추가 −0.2/h,
  10℃↓ −0.15/h. 물·곁순은 잘 관리했다고 보고 뺌), 출하한 날의 kg으로 가중한 평균 열매 크기 = 0.5 + 0.5 × 활력/100
비교: 작기별 게임 열매 크기 vs 실제 열매 무게·화방당 수량 (순위 상관, 더운 작기 vs 시원한 작기)
"""
import collections
import csv
import io
import os
import re
import statistics as st
from datetime import datetime

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
RAW = os.path.join(ROOT, 'data', '농촌진흥청_스마트팜 현장 농가 데이터')

# growth.ts GROWTH_RULES (12-22)
START_V, GOOD, HOT, XHOT, COLD = 80, 0.04, -0.2, -0.2, -0.15
MIN_RATIO = 0.5
DAY_START, DAY_END = 7, 19


def read(rel):
    raw = open(os.path.join(RAW, rel), 'rb').read()
    for enc in ('utf-8-sig', 'cp949'):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            pass
    raise ValueError(rel)


def norm(s):
    return re.sub(r'(시|군)$', '', s.strip())


def fnum(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


crops = {}
for y in ('2022', '2023'):
    info = {}
    for r in csv.DictReader(io.StringIO(read(f'{y}/4.재배정보/{y}_재배정보_통합_VF.csv'))):
        if r['품목'] == '완숙토마토':
            info[(norm(r['시군']), r['농가명'].strip(), r['작기'].strip())] = r
    sales = collections.defaultdict(lambda: collections.defaultdict(float))
    rows_n = collections.Counter()
    for r in csv.DictReader(io.StringIO(read(f'{y}/3.생산/{y}_판매_통합.csv'))):
        if r['품목'] != '완숙토마토':
            continue
        kg = fnum(r['총출하량'])
        if kg is None:
            continue
        k = (norm(r['시군']), r['농가명'], r['작기'])
        sales[k][r['출하일자'][:10]] += kg
        rows_n[k] += 1
    last = collections.defaultdict(lambda: collections.defaultdict(int))
    setmax = collections.defaultdict(lambda: collections.defaultdict(lambda: collections.defaultdict(int)))
    first = collections.defaultdict(lambda: collections.defaultdict(dict))
    for r in csv.DictReader(io.StringIO(read(f'{y}/2.생육/완숙토마토_{y}_생육_통합.csv'))):
        tr = fnum(r['화방번호'])
        if tr is None:
            continue
        tr = int(tr)
        k = (norm(r['시군']), r['농가명'], r['작기'])
        ind = (r['개체번호'], r['줄기번호'])
        last[k][ind] = max(last[k][ind], tr)
        f = fnum(r['화방별개화수'])
        if f is not None and f > 0:
            dd = r['조사일자'][:10]
            if dd < first[k][ind].get(tr, '9999'):
                first[k][ind][tr] = dd
        s = fnum(r['화방별착과수'])
        if s is not None and 0 <= s <= 15:
            setmax[k][ind][tr] = max(setmax[k][ind][tr], int(s))
    for k, days in sales.items():
        i, tm = info.get(k), last.get(k)
        if not i or not tm:
            continue
        area = fnum(i['식부면적']) or fnum(i['전체면적'])
        dens = fnum(i['재식밀도'])
        if not area or not dens:
            continue
        kg = sum(days.values())
        months = {d[:7] for d in days}
        trusses = st.median(tm.values())
        fruits = st.median(sum(v.values()) for v in setmax[k].values()) if setmax.get(k) else None
        plants = area * dens
        c = {'y': y, 'key': k, 'name': f'{y}-{k[0]}-{k[1]}-{k[2]}', 'kg': kg, 'rows': rows_n[k], 'months': len(months),
             'dens': dens, 'trusses': trusses, 'per_py': kg / area, 'per_truss': kg / plants / trusses,
             'fruits': fruits, 'fruit_g': (kg / plants / fruits * 1000) if fruits else None,
             'fruits_per_truss': (fruits / trusses) if fruits else None, 'days': days,
             'plants': plants, 'setmax': setmax.get(k, {}), 'first': first.get(k, {})}
        crops[c['name']] = c

EXCLUDE = {'2022-완주-16-1'}  # 겨울 7일 평균 34~38℃ — 센서 오류 (heat-set-check.py와 같음)
ok = {n: c for n, c in crops.items()
      if n not in EXCLUDE and c['rows'] >= 20 and c['months'] >= 4 and 5 <= c['dens'] <= 12 and c['per_py'] <= 150 and c['trusses'] >= 20}

# 환경: 필요한 작기만 모음
need = {(c['y'], c['key']) for c in ok.values()}
temps = collections.defaultdict(dict)  # (y,key) -> {datetime: temp}
for y in ('2022', '2023'):
    for r in csv.DictReader(io.StringIO(read(f'{y}/1.환경/{y}_환경_통합v1.csv'))):
        if r['품목'] != '완숙토마토':
            continue
        k = (y, (norm(r['시군']), r['농가명'], r['작기']))
        if k not in need:
            continue
        t = fnum(r['온도_내부'])
        if t is None or not -10 < t < 55:
            continue
        try:
            dt = datetime.strptime(r['측정시간'].strip(), '%Y-%m-%d %H:%M')
        except ValueError:
            continue
        temps[k][dt] = t

out = []
for n, c in ok.items():
    tm = temps.get((c['y'], c['key']), {})
    if len(tm) < 24 * 60:
        print(f'  환경 기록 부족해서 뺌: {n} ({len(tm)}시간)')
        continue
    byday = collections.defaultdict(list)
    for dt, t in tm.items():
        byday[dt.date()].append((dt.hour, t))
    hot = xhot = cold = good = 0.0
    v = START_V
    vday = {}
    for d in sorted(byday):
        dh = dx = dc = dg = 0
        for h, t in byday[d]:
            day = DAY_START <= h < DAY_END
            if day and t >= 30:
                dh += 1
            if day and t >= 35:
                dx += 1
            if t <= 10:
                dc += 1
            if (day and 25 <= t <= 28) or (not day and 15 <= t <= 18):
                dg += 1
        hot += dh
        xhot += dx
        cold += dc
        good += dg
        v = min(100, max(0, v + dg * GOOD + dh * HOT + dx * XHOT + dc * COLD))
        vday[d.isoformat()] = v
    wsum = wkg = 0.0
    for d, kg in c['days'].items():
        if d in vday:
            wsum += kg * (MIN_RATIO + (1 - MIN_RATIO) * vday[d] / 100)
            wkg += kg
    size = wsum / wkg if wkg else None
    ndays = len(byday)
    c['byday'] = byday
    c['vday'] = vday
    out.append({**c, 'hot_wk': hot / ndays * 7, 'xhot_wk': xhot / ndays * 7, 'cold_wk': cold / ndays * 7, 'good_wk': good / ndays * 7,
                'game_size': size, 'ndays': ndays, 'vmin': min(vday.values())})


def rank(xs):
    o = sorted(range(len(xs)), key=lambda i: xs[i])
    r = [0.0] * len(xs)
    for k, i in enumerate(o):
        r[i] = k
    return r


def spearman(a, b):
    ra, rb = rank(a), rank(b)
    ma, mb = st.mean(ra), st.mean(rb)
    num = sum((x - ma) * (y - mb) for x, y in zip(ra, rb))
    den = (sum((x - ma) ** 2 for x in ra) * sum((y - mb) ** 2 for y in rb)) ** 0.5
    return num / den if den else float('nan')


out = [o for o in out if o['game_size'] is not None]
out.sort(key=lambda o: o['hot_wk'])
print(f'\n비교한 작기 {len(out)}개 (낮 30℃↑ 시간이 적은 순)')
print(f"  {'작기':<18} {'30℃↑h/주':>8} {'35℃↑':>6} {'10℃↓':>6} {'게임 크기':>8} {'최저활력':>6} | {'실제 열매g':>8} {'화방당열매':>8} {'화방당kg':>8}")
for o in out:
    fg = f"{o['fruit_g']:.0f}" if o['fruit_g'] else '-'
    fpt = f"{o['fruits_per_truss']:.1f}" if o['fruits_per_truss'] else '-'
    print(f"  {o['name']:<18} {o['hot_wk']:8.1f} {o['xhot_wk']:6.1f} {o['cold_wk']:6.1f} {o['game_size']:8.2f} {o['vmin']:6.0f} | {fg:>8} {fpt:>8} {o['per_truss']:8.3f}")

hw = [o['hot_wk'] for o in out]
gs = [o['game_size'] for o in out]
pt = [o['per_truss'] for o in out]
fw = [(o['hot_wk'], o['game_size'], o['fruit_g']) for o in out if o['fruit_g']]
print('\n순위 상관 (−1 ~ 1, 0이면 관계 없음)')
print(f'  30℃↑ 시간 vs 게임 열매 크기   {spearman(hw, gs):+.2f}  (게임 식이 더위를 얼마나 크기에 반영하는지)')
print(f'  30℃↑ 시간 vs 실제 화방당 kg   {spearman(hw, pt):+.2f}')
print(f'  게임 열매 크기 vs 실제 화방당 kg {spearman(gs, pt):+.2f}')
if len(fw) >= 5:
    print(f'  30℃↑ 시간 vs 실제 열매 무게   {spearman([a for a, _, _ in fw], [c for _, _, c in fw]):+.2f}  (열매 무게가 있는 {len(fw)}작기)')
    print(f'  게임 열매 크기 vs 실제 열매 무게 {spearman([b for _, b, _ in fw], [c for _, _, c in fw]):+.2f}')

half = len(out) // 2
cool, hotc = out[:half], out[-half:]
def med(xs):
    xs = [x for x in xs if x]
    return st.median(xs) if xs else float('nan')
print(f'\n시원한 {half}작기 vs 더운 {half}작기 (중간값)')
print(f"  낮 30℃↑ 시간/주      {med([o['hot_wk'] for o in cool]):6.1f} → {med([o['hot_wk'] for o in hotc]):6.1f}")
gc, gh = med([o['game_size'] for o in cool]), med([o['game_size'] for o in hotc])
print(f'  게임 열매 크기        {gc:6.2f} → {gh:6.2f}  ({(gh / gc - 1) * 100:+.0f}%)')
pc, ph = med([o['per_truss'] for o in cool]), med([o['per_truss'] for o in hotc])
print(f'  실제 화방당 kg        {pc:6.3f} → {ph:6.3f}  ({(ph / pc - 1) * 100:+.0f}%)')
fc, fh = med([o['fruit_g'] for o in cool]), med([o['fruit_g'] for o in hotc])
print(f'  실제 열매 무게 g      {fc:6.0f} → {fh:6.0f}  ({(fh / fc - 1) * 100:+.0f}%)')


# ───────── 같은 농가 안에서: 열매가 큰 동안 더웠던 화방 vs 시원했던 화방 ─────────
# 화방 개화일 = 개체·줄기별 첫 개화 조사일의 중간값, 수확일 = 개화부터 Adams 성숙 속도(growth.ts ripenRate)를 더해 1이 되는 날
# 달마다: 그 달에 거둔 화방들의 달린 열매 수(포기당) → 출하 kg ÷ 포기 수 ÷ 열매 수 = 그 달 열매 무게
# 그 달 화방들이 열매를 키우는 동안(개화 → 수확)의 낮 30℃↑ 시간/주와, 게임 활력으로 본 크기(수확일 활력)를 같이 봄
# 농가마다 중간값으로 나눠(상대값) 농가 차이를 지우고 모음. 첫 달·마지막 달(일부만 거둠)은 뺌
RIPEN = [(7, 0), (14, 1 / 95), (18, 1 / 65), (22, 1 / 46), (26, 1 / 42)]


def ripen(t):
    if t <= 7:
        return 0
    if t >= 26:
        return 1 / 42
    for (t0, r0), (t1, r1) in zip(RIPEN, RIPEN[1:]):
        if t <= t1:
            return r0 + (r1 - r0) * (t - t0) / (t1 - t0)


from datetime import date, timedelta
pool = []
print('\n같은 농가 안에서 달마다 (열매 무게·크기는 그 농가 중간값 = 1)')
for o in out:
    days = sorted(o['byday'])
    mean_t = {d: st.mean(t for _, t in o['byday'][d]) for d in days}
    hot_d = {d: sum(1 for h, t in o['byday'][d] if DAY_START <= h < DAY_END and t >= 30) for d in days}
    fl = collections.defaultdict(list)
    for ind, m in o['first'].items():
        for tr, dd in m.items():
            fl[tr].append(dd)
    fruit_tr = collections.defaultdict(list)
    for ind, m in o['setmax'].items():
        for tr, n in m.items():
            fruit_tr[tr].append(n)
    month_fruits = collections.defaultdict(float)
    month_heat = collections.defaultdict(list)
    month_game = collections.defaultdict(list)
    for tr, ds in fl.items():
        if len(ds) < 3 or tr not in fruit_tr:
            continue
        f0 = date.fromisoformat(sorted(ds)[len(ds) // 2])
        acc, d, hh, nd = 0.0, f0, 0, 0
        while acc < 1 and d <= days[-1]:
            if d in mean_t:
                acc += ripen(mean_t[d])
                hh += hot_d[d]
                nd += 1
            d += timedelta(days=1)
        if acc < 1 or nd < 20:
            continue
        mkey = d.isoformat()[:7]
        nf = st.median(fruit_tr[tr])
        month_fruits[mkey] += nf
        month_heat[mkey].append((hh / nd * 7, nf))
        v = o['vday'].get(d.isoformat())
        if v is not None:
            month_game[mkey].append((MIN_RATIO + (1 - MIN_RATIO) * v / 100, nf))
    month_kg = collections.defaultdict(float)
    for dd, kg in o['days'].items():
        month_kg[dd[:7]] += kg
    ms = sorted(m for m in month_fruits if month_fruits[m] > 0 and month_kg.get(m, 0) > 0)
    ms = ms[1:-1]
    if len(ms) < 4:
        continue
    rows = []
    for m in ms:
        g = month_kg[m] / o['plants'] / month_fruits[m] * 1000
        heat = sum(h * n for h, n in month_heat[m]) / sum(n for _, n in month_heat[m])
        gm = month_game.get(m)
        game = sum(x * n for x, n in gm) / sum(n for _, n in gm) if gm else None
        rows.append((m, heat, g, game))
    mg = st.median(r[2] for r in rows)
    gg = [r[3] for r in rows if r[3] is not None]
    mgame = st.median(gg) if gg else None
    line = []
    for m, heat, g, game in rows:
        rel = g / mg
        relg = game / mgame if (game is not None and mgame) else None
        pool.append((heat, rel, relg))
        line.append(f"{m[2:]} {heat:4.1f}h {rel:4.2f}" + (f"/{relg:4.2f}" if relg else ''))
    print(f"  {o['name']:<18} " + ' · '.join(line))

print('  (달 30℃↑h/주 실제/게임)')
if pool:
    bins = [(0, 3), (3, 8), (8, 15), (15, 99)]
    print('\n모든 농가를 모아 더위 구간별 (중간값, 농가 중간 = 1)')
    for lo, hi in bins:
        xs = [p for p in pool if lo <= p[0] < hi]
        if not xs:
            continue
        real = st.median(p[1] for p in xs)
        gm = [p[2] for p in xs if p[2]]
        game = st.median(gm) if gm else float('nan')
        print(f'  열매 키우는 동안 낮 30℃↑ {lo:>2}~{hi if hi < 99 else "":>2}h/주  달 {len(xs):>3}개  실제 열매 무게 {real:4.2f}  게임 크기 {game:4.2f}')
    print(f"  순위 상관: 더위 vs 실제 무게 {spearman([p[0] for p in pool], [p[1] for p in pool]):+.2f}, "
          f"더위 vs 게임 크기 {spearman([p[0] for p in pool if p[2]], [p[2] for p in pool if p[2]]):+.2f}")
