"""
고온 착과 기준 확인 (12-17): 실제 농가 화방 착과율 vs 꽃 핀 뒤 7일 하루 평균 온실 온도

  python scripts/validate/heat-set-check.py

데이터: data/농촌진흥청_스마트팜 현장 농가 데이터/{2022,2023,2024} 완숙토마토
  - 2.생육: 화방번호·화방별꽃수·화방별개화수·화방별착과수 (주 1회쯤 조사)
  - 1.환경: 온도_내부 (1시간)
방법:
  - 개체·줄기·화방마다 꽃수·착과수의 최댓값 → 착과율 = 착과수 ÷ 꽃수 (1 넘으면 1, 꽃 2개 미만은 뺌)
  - 개화일 = 개체별 첫 개화 조사일의 중간값 − 3일 (조사가 주 1회라 평균 3.5일 늦게 잡힘)
  - 화방 착과율 = 개체 3개 이상의 중간값, 7일 평균 = 개화일부터 7일 하루 평균(하루 20시간↑ 기록, 5일↑)
  - 작기마다 18~24℃ 화방 착과율 중간값을 "평소"로 보고 나눈 값(기준 대비)을 온도 구간별로 봄
    (농가마다 솎는 개수가 달라 착과율 자체는 농가 차이가 큼)
결과는 src/engine/growth.ts GROWTH_RULES.heatSetMeanOk 주석에 정리
"""
import collections
import csv
import datetime as dt
import io
import os
import statistics as st

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
RAW = os.path.join(ROOT, 'data', '농촌진흥청_스마트팜 현장 농가 데이터')
ENV = {
    '2022': '2022/1.환경/2022_환경_통합v1.csv',
    '2023': '2023/1.환경/2023_환경_통합v1.csv',
    '2024': '2024/1.환경/2024_환경_통합_딸기,방울토마토,완숙토마토,파프리카.csv',
}
# 센서 오류로 보이는 작기 (한겨울 7일 평균 34~38℃)
EXCLUDE = {'2022-완주-16-1'}


def read(rel):
    raw = open(os.path.join(RAW, rel), 'rb').read()
    for enc in ('utf-8-sig', 'cp949'):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            pass
    raise ValueError(rel)


def parse_day(s):
    d = s.split(' ')[0].replace('/', '-').replace('.', '-')
    return dt.date(*map(int, d.split('-')))


rows = []
for y, env_path in ENV.items():
    hourly = collections.defaultdict(lambda: collections.defaultdict(list))
    rdr = csv.reader(io.StringIO(read(env_path)))
    head = next(rdr)
    ti = head.index('온도_내부')
    for r in rdr:
        if r[2] != '완숙토마토':
            continue
        try:
            t = float(r[ti])
            d = parse_day(r[5])
        except (ValueError, TypeError):
            continue
        if -5 < t < 45:
            hourly[(r[1], r[4], r[3])][d].append(t)
    daily = {k: {d: sum(v) / len(v) for d, v in dd.items() if len(v) >= 20} for k, dd in hourly.items()}

    per = collections.defaultdict(lambda: {'fl': 0.0, 'se': 0.0, 'first': None})
    for r in csv.DictReader(io.StringIO(read(f'{y}/2.생육/완숙토마토_{y}_생육_통합.csv'))):
        try:
            tr = int(float(r['화방번호']))
            fl = float(r['화방별꽃수'] or 0)
            op = float(r['화방별개화수'] or 0)
            se = float(r['화방별착과수'] or 0)
            d = dt.date.fromisoformat(r['조사일자'][:10])
        except (ValueError, TypeError):
            continue
        p = per[(r['시군'], r['농가명'], r['작기'], r['개체번호'], r['줄기번호'], tr)]
        p['fl'] = max(p['fl'], fl)
        p['se'] = max(p['se'], se)
        if op > 0 and (p['first'] is None or d < p['first']):
            p['first'] = d

    by_truss = collections.defaultdict(list)
    for (sg, fm, sk, _i, _s, tr), p in per.items():
        if p['fl'] >= 2 and p['first']:
            by_truss[(sg, fm, sk, tr)].append((min(1.0, p['se'] / p['fl']), p['first']))
    for (sg, fm, sk, tr), lst in by_truss.items():
        crop = f'{y}-{sg}-{fm}-{sk}'
        if len(lst) < 3 or crop in EXCLUDE or (sg, fm, sk) not in daily:
            continue
        flower = sorted(x[1] for x in lst)[len(lst) // 2] - dt.timedelta(days=3)
        dm = daily[(sg, fm, sk)]
        v = [dm[flower + dt.timedelta(days=i)] for i in range(7) if flower + dt.timedelta(days=i) in dm]
        if len(v) < 5:
            continue
        rows.append({'crop': crop, 'tr': tr, 'mean7': sum(v) / len(v), 'set': st.median(x[0] for x in lst)})

groups = collections.defaultdict(list)
for r in rows:
    if 18 <= r['mean7'] <= 24:
        groups[r['crop']].append(r['set'])
base = {c: st.median(v) for c, v in groups.items() if len(v) >= 3 and st.median(v) > 0}

print(f'화방 {len(rows)}개 · 작기 {len({r["crop"] for r in rows})}개 (평소 착과율을 구한 작기 {len(base)}개)')
print('7일 평균(℃) | 화방 | 작기 | 착과율 중간 | 기준 대비 중간 | 기준 대비 25% 지점')
for lo, hi in [(0, 18), (18, 20), (20, 22), (22, 24), (24, 25), (25, 26), (26, 27), (27, 28), (28, 29), (29, 30), (30, 40)]:
    s = [r for r in rows if lo <= r['mean7'] < hi]
    if not s:
        continue
    rel = sorted(min(1.5, r['set'] / base[r['crop']]) for r in s if r['crop'] in base)
    q = f'{rel[len(rel) // 4]:.2f}' if rel else '-'
    med = f'{st.median(rel):.2f}' if rel else '-'
    print(f'{lo}~{hi} | {len(s)} | {len({r["crop"] for r in s})} | {st.median(r["set"] for r in s):.2f} | {med} | {q} (n={len(rel)})')
