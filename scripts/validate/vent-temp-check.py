"""
농부의 낮 환기 온도를 농가 기록에서 추정할 수 있는지 확인 (12-22, 박서우)

왜: 지금 내 온실(src/sim/greenhouse.ts)은 낮에 실제 농부 기록을 그대로 두고,
    내 천창 온도보다 높을 때만 식힌다. 그래서 농부보다 늦게 열어도 더워지지 않는다.
    "내 설정 − 농부 설정"만큼 바꾸려면 농부가 몇 ℃에서 창을 열었는지 알아야 한다.

생각: 환기는 온도에 뚜껑을 씌운다. 햇빛이 강하고 바깥이 서늘한 날(창을 열면 식힐 수 있는 날)
      온실 안 낮 최고가 매일 비슷한 높이에서 멈추면, 그 높이가 농부의 환기 온도다.
  ① 맑은 날 낮 최고의 중간값 = 추정 환기 온도, 흩어짐(25~75%)이 좁을수록 믿을 만함
  ② 햇빛 세기별 온실 안 온도: 뚜껑이 있으면 햇빛이 더 세져도 온도가 더 안 오른다
  ③ 다시 맞혀 보기: 낮 최고 ≈ max(추정 환기 온도, 바깥 최고 + 2)가
      그냥 그 달 평균으로 맞힐 때보다 오차가 작은지

실행: python scripts/validate/vent-temp-check.py
"""
import json
import statistics as st
from collections import defaultdict
from datetime import date, timedelta

FARMS = ['gwangju', 'sacheon', 'gimje', 'cheorwon']
SUNNY_MJ = 12.0        # 하루 일사 합이 이 이상이면 맑은 날 (MJ/㎡)
COOL_OUT_MAX = 22.0    # 바깥 낮 최고가 이 아래인 날만 (창을 열면 식힐 수 있는 날)
SUN_BINS = [(0.3, 0.8), (0.8, 1.3), (1.3, 1.8), (1.8, 9)]  # 시간당 일사 MJ/㎡


def q(xs, p):
    xs = sorted(xs)
    if not xs:
        return float('nan')
    k = (len(xs) - 1) * p
    f = int(k)
    c = min(f + 1, len(xs) - 1)
    return xs[f] + (xs[c] - xs[f]) * (k - f)


def estimated_hours(d):
    """실측이 아닌 시간(빌림·채움)은 뺀다"""
    bad = set()
    start = date.fromisoformat(d['start'])
    for e in d['estimated']:
        if e['field'] not in ('inside.temp', 'outside.temp'):
            continue
        a = date.fromisoformat(e['from'][:10])
        h0 = (a - start).days * 24 + int(e['from'][11:13])
        bad.update(range(h0, h0 + e['hours']))
    return bad


def run(fid):
    d = json.load(open(f'src/data/farms/{fid}.json', encoding='utf-8'))
    tin, tout, sol = d['inside']['temp'], d['outside']['temp'], d['outside']['solar']
    start = date.fromisoformat(d['start'])
    bad = estimated_hours(d)
    in_crop = set()
    for c in d['crops']:
        in_crop.update(range(c['hourFrom'], c['hourTo'] + 1))

    days = defaultdict(dict)  # 달 → 날 → 값
    bins = defaultdict(lambda: defaultdict(list))  # 달 → 햇빛 칸 → 안 온도
    for day0 in range(0, d['hours'], 24):
        hs = range(day0, min(day0 + 24, d['hours']))
        if any(h not in in_crop or h in bad or tin[h] is None or tout[h] is None or sol[h] is None for h in hs):
            continue
        dt = start + timedelta(days=day0 // 24)
        m = dt.strftime('%Y-%m')
        day_hours = [h for h in hs if 9 <= h - day0 <= 16]
        sun = sum(sol[h] for h in hs)
        out_max = max(tout[h] for h in day_hours)
        in_max = max(tin[h] for h in day_hours)
        days[m][dt] = (sun, out_max, in_max)
        if out_max <= COOL_OUT_MAX:
            for h in day_hours:
                for i, (lo, hi) in enumerate(SUN_BINS):
                    if lo <= sol[h] < hi:
                        bins[m][i].append(tin[h])

    print(f'\n■ {d["name"]} ({fid})  밤 난방 추정 {d["nightHeatSet"]}℃')
    print('  달       맑고서늘한날  추정환기℃  25~75%     ±1.5℃안   | 햇빛세기별 안 온도 중간값(약→강)   | 다시맞히기 오차: 추정 / 달평균')
    all_err, all_base = [], []
    for m in sorted(days):
        allday = days[m]
        pick = [v for v in allday.values() if v[0] >= SUNNY_MJ and v[1] <= COOL_OUT_MAX]
        bin_txt = ' '.join(f'{st.median(bins[m][i]):5.1f}' if len(bins[m][i]) >= 5 else '   - ' for i in range(len(SUN_BINS)))
        if len(pick) < 4:
            print(f'  {m}  {len(pick):4d}일        (맑고 서늘한 날 부족)                   | {bin_txt}')
            continue
        mx = [v[2] for v in pick]
        tv = st.median(mx)
        lo, hi = q(mx, 0.25), q(mx, 0.75)
        near = sum(abs(x - tv) <= 1.5 for x in mx) / len(mx)
        # 다시 맞히기: 그 달 맑은 날 전부(바깥 더운 날 포함)
        sunny = [v for v in allday.values() if v[0] >= SUNNY_MJ]
        mean_max = st.mean(v[2] for v in sunny)
        err = [abs(max(tv, v[1] + 2) - v[2]) for v in sunny]
        base = [abs(mean_max - v[2]) for v in sunny]
        all_err += err
        all_base += base
        print(f'  {m}  {len(pick):4d}일     {tv:6.1f}    {lo:5.1f}~{hi:5.1f}   {near*100:4.0f}%     | {bin_txt}   | {st.mean(err):4.1f} / {st.mean(base):4.1f}℃')
    if all_err:
        print(f'  전체 다시 맞히기 평균 오차: 추정 환기 온도 {st.mean(all_err):.1f}℃ / 달 평균 {st.mean(all_base):.1f}℃')


if __name__ == '__main__':
    for f in FARMS:
        run(f)
