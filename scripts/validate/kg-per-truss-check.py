"""
포기당 화방 하나 수량 확인 (12-17): 창업 시뮬레이터 수확량 기준 FARM_KG_PER_TRUSS (src/engine/growth.ts)

  python scripts/validate/kg-per-truss-check.py

데이터: data/농촌진흥청_스마트팜 현장 농가 데이터/{2022,2023} 완숙토마토
  - 3.생산 판매_통합: 총출하량(kg)을 작기마다 더함
  - 4.재배정보: 식부면적(평, 없으면 전체면적), 재식밀도(주/평)
  - 2.생육: 개체·줄기마다 마지막 화방번호 → 작기 중간값 = 화방 수
  (2024 재배정보는 xlsx라 이 스크립트에서는 뺌)
화방당 수량 = 출하 kg ÷ (면적 × 밀도) ÷ 화방 수
걸러 내는 기준 (기록이 불완전하거나 단위가 다른 작기):
  - 출하 20줄 이상, 출하한 달 4개월 이상 (한두 줄짜리 요약 기록 제외)
  - 재식밀도 5~12주/평 (25~50으로 적힌 작기는 단위가 다른 것으로 보임)
  - 평당 출하 150kg 이하
  - 화방 20개 이상 (생육 조사가 작기 중간에 끝나면 화방 수가 적게 잡혀 화방당 값이 부풀려짐)
"""
import collections
import csv
import io
import os
import re
import statistics as st

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
RAW = os.path.join(ROOT, 'data', '농촌진흥청_스마트팜 현장 농가 데이터')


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


rows = []
for y in ('2022', '2023'):
    info = {}
    for r in csv.DictReader(io.StringIO(read(f'{y}/4.재배정보/{y}_재배정보_통합_VF.csv'))):
        if r['품목'] == '완숙토마토':
            info[(norm(r['시군']), r['농가명'].strip(), r['작기'].strip())] = r
    sales = collections.defaultdict(lambda: [0.0, 0, set()])
    for r in csv.DictReader(io.StringIO(read(f'{y}/3.생산/{y}_판매_통합.csv'))):
        if r['품목'] != '완숙토마토':
            continue
        try:
            kg = float(r['총출하량'] or 0)
        except ValueError:
            continue
        s = sales[(norm(r['시군']), r['농가명'], r['작기'])]
        s[0] += kg
        s[1] += 1
        s[2].add(r['출하일자'][:7])
    last = collections.defaultdict(lambda: collections.defaultdict(int))
    for r in csv.DictReader(io.StringIO(read(f'{y}/2.생육/완숙토마토_{y}_생육_통합.csv'))):
        try:
            tr = int(float(r['화방번호']))
        except (ValueError, TypeError):
            continue
        k = (norm(r['시군']), r['농가명'], r['작기'])
        ind = (r['개체번호'], r['줄기번호'])
        last[k][ind] = max(last[k][ind], tr)
    for k, (kg, n, months) in sales.items():
        i, tm = info.get(k), last.get(k)
        if not i or not tm:
            continue
        try:
            area = float(i['식부면적'] or i['전체면적'])
            dens = float(i['재식밀도'])
        except ValueError:
            continue
        trusses = st.median(tm.values())
        rows.append({'crop': f'{y}-{k[0]}-{k[1]}-{k[2]}', 'kg': kg, 'rows': n, 'months': len(months), 'dens': dens,
                     'trusses': trusses, 'per_py': kg / area, 'per_truss': kg / (area * dens) / trusses})

ok = [r for r in rows if r['rows'] >= 20 and r['months'] >= 4 and 5 <= r['dens'] <= 12 and r['per_py'] <= 150 and r['trusses'] >= 20]
v = sorted(r['per_truss'] for r in ok)
print(f'출하·재배정보·생육이 모두 있는 작기 {len(rows)}개 → 기준을 통과한 작기 {len(ok)}개')
for r in sorted(ok, key=lambda r: r['per_truss']):
    print(f"  {r['crop']:<18} 화방당 {r['per_truss']:.3f}kg  화방 {r['trusses']:>4}  평당 {r['per_py']:6.1f}kg  밀도 {r['dens']}")
print(f'화방당 수량 중간 {st.median(v):.3f}kg (25~75% {st.quantiles(v, n=4)[0]:.3f}~{st.quantiles(v, n=4)[2]:.3f}), '
      f'평당 출하 중간 {st.median(r["per_py"] for r in ok):.1f}kg')
