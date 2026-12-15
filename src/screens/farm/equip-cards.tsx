/**
 * 설계 화면 장비 고르기 (담당: 최준원) — 12-14 화면 시안 "새 설계 A · 사업별 카드" 그대로
 * 제어기 · 현대화 장비 · 보온·차광 · 난방기 카드 넷. 카드마다 신청하는 지원사업과 보조율이 붙음.
 * 제어기 카드의 "설명 보기"를 누르면 센서→장비 연결 그림이 펼쳐짐 (시안 "제어기 카드 · 연결 그림", 접힌 채 시작).
 */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { G, Path, Rect, Text as SvgText } from 'react-native-svg';

import { FontFamily } from '@/constants/theme';
import { curtainInfo, equipInfo, hpSupported, man, oilHeaterInfo, type Controller, type CurtainKind, type EquipKey, type FarmPlan, type HeaterKind } from '@/sim/farm-plan';

import { P, T } from './ui';

type Chip = { label: string; sub: string; on: boolean; pick: () => void };

function Section({ title, tag, tagC, cols, opts, note, noteC, children }: {
  title: string; tag: string; tagC: string; cols: number; opts: Chip[]; note?: string; noteC?: string; children?: React.ReactNode;
}) {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  const rows: Chip[][] = [];
  for (let i = 0; i < opts.length; i += cols) rows.push(opts.slice(i, i + cols));
  return (
    <View style={{ backgroundColor: P.surface, borderWidth: 1, borderColor: P.border, borderRadius: 12, paddingTop: 9, paddingHorizontal: 10, paddingBottom: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <T size={13} w="bold">{title}</T>
        <T size={10.5} color={tagC} style={{ textAlign: 'right', flexShrink: 1 }}>{tag}</T>
      </View>
      <View style={{ gap: 4, marginTop: 7 }}>
        {rows.map((r, ri) => (
          <View key={ri} style={{ flexDirection: 'row', gap: 4 }}>
            {r.map((o) => (
              <Pressable
                key={o.label}
                accessibilityRole={cols === 2 && title === '제어기' ? 'radio' : 'checkbox'}
                accessibilityState={{ checked: o.on, selected: o.on }}
                onPress={o.pick}
                style={{ flex: 1, minHeight: 44, borderRadius: 8, borderWidth: 1, borderColor: o.on ? P.accent : P.border2, backgroundColor: o.on ? P.accent : P.surface2, paddingVertical: 4, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' }}>
                <T size={12} w="bold" color={o.on ? P.onAccent : P.sub} style={{ lineHeight: 15, textAlign: 'center' }} numberOfLines={1}>{o.label}</T>
                <T size={10} color={o.on ? P.onAccent : P.sub} style={{ lineHeight: 12, opacity: 0.8, textAlign: 'center' }} numberOfLines={1}>{o.sub}</T>
              </Pressable>
            ))}
            {Array.from({ length: cols - r.length }, (_, i) => <View key={`e${i}`} style={{ flex: 1 }} />)}
          </View>
        ))}
      </View>
      {note ? <T size={10.5} color={noteC ?? P.sub} style={{ lineHeight: 15, marginTop: 6 }}>{note}</T> : null}
      {children}
    </View>
  );
}

/** 센서 → 장비 연결 그림 (단순: 1:1 선 넷 / 복합: 넷이 "함께 판단"으로 모였다가 넷으로) */
export function ControlDiagram({ simple }: { simple: boolean }) {
  'use no memo';
  const sensors = simple ? ['안 온도', '바깥 온도', '습도', '흙 수분'] : ['안 온도', '빛(일사)', '바람', '습도'];
  const actuators = simple ? ['천창', '보온커튼', '유동팬', '관수'] : ['천창', '보온커튼', '난방기', '유동팬'];
  const ys = [15, 52, 89, 126];
  const [w, setW] = useState(120);
  const X = (v: number) => (v * w) / 120;
  const box = (label: string) => (
    <View key={label} style={{ paddingVertical: 4, borderRadius: 7, backgroundColor: P.track, borderWidth: 1, borderColor: P.border2 }}>
      <T size={11} style={{ textAlign: 'center' }}>{label}</T>
    </View>
  );
  const font = { fontFamily: FontFamily.regular };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
      <View style={{ width: 92, gap: 5 }}>
        <T size={9.5} color={P.faint} style={{ textAlign: 'center' }}>센서</T>
        {sensors.map(box)}
      </View>
      <View style={{ flex: 1, marginTop: 16 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {/* 가운데 칸 너비에 맞춰 선을 늘림 (x는 시안 120 기준 좌표를 비율로) */}
        <Svg viewBox={`0 0 ${w} 150`} width={w} height={150}>
          {simple ? (
            <>
              <G stroke={P.accent} strokeWidth={1.6} fill="none">
                {ys.map((y) => <Path key={y} d={`M0 ${y} H${w}`} />)}
              </G>
              <G fill={P.accent}>{ys.map((y) => <Path key={y} d={`M${w} ${y} l-6 -3.5 v7z`} />)}</G>
              {['25℃ 넘으면', '바깥 10℃ 아래면', '95% 넘으면', '마르면'].map((l, i) => (
                <SvgText key={l} x={w / 2} y={ys[i] - 5} textAnchor="middle" fontSize={8.5} fill={P.mute} {...font}>{l}</SvgText>
              ))}
            </>
          ) : (
            <>
              <G stroke={P.heat} strokeWidth={1.4} fill="none">
                {[[15, 70], [52, 72], [89, 78], [126, 80]].map(([y0, y1]) => <Path key={y0} d={`M0 ${y0} C${X(28)} ${y0} ${X(30)} ${y1} ${X(60) - 16} ${y1}`} />)}
                {ys.map((y) => <Path key={y} d={`M${X(60) + 16} 75 C${X(95)} 75 ${X(96)} ${y} ${w} ${y}`} />)}
              </G>
              <Rect x={X(60) - 16} y={58} width={32} height={34} rx={7} fill={P.warnChip} stroke={P.heat} />
              <SvgText x={X(60)} y={73} textAnchor="middle" fontSize={8.5} fill={P.warn} fontFamily={FontFamily.bold}>함께</SvgText>
              <SvgText x={X(60)} y={84} textAnchor="middle" fontSize={8.5} fill={P.warn} fontFamily={FontFamily.bold}>판단</SvgText>
            </>
          )}
        </Svg>
      </View>
      <View style={{ width: 92, gap: 5 }}>
        <T size={9.5} color={P.faint} style={{ textAlign: 'center' }}>장비</T>
        {actuators.map(box)}
      </View>
    </View>
  );
}

function ControllerExplain({ simple }: { simple: boolean }) {
  'use no memo';
  const [open, setOpen] = useState(false);
  return (
    <View style={{ marginTop: 8 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ minHeight: 32, justifyContent: 'center' }}>
        <T size={11.5} w="bold" color={P.accent}>{open ? '설명 접기 ▴' : '설명 보기 ▾'}</T>
      </Pressable>
      {open ? (
        <View style={{ backgroundColor: P.surface2, borderRadius: 10, paddingTop: 10, paddingHorizontal: 8, paddingBottom: 8 }}>
          <T size={12} w="bold" color={P.noteText}>{simple ? '센서 하나가 장비 하나를 움직여요' : '여러 센서를 함께 보고 장비들을 움직여요'}</T>
          <ControlDiagram simple={simple} />
          <T size={11} color={P.sub} style={{ lineHeight: 16, marginTop: 8 }}>
            {simple
              ? '정한 값에 닿으면 켜고 꺼요. 단동이나 낮은 하우스, 한 해 두 번 짓는 농가에 맞아요.'
              : '예를 들어 햇빛이 강하면 25℃가 되기 전에 천창을 미리 열어요. 규모와 시설을 갖춘 수경재배 농가에 맞아요.'}
          </T>
          <View style={{ marginTop: 7, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 8, backgroundColor: P.noteBg }}>
            <T size={11} color={P.noteText} style={{ lineHeight: 16 }}>
              {simple
                ? '게임에서: 낮 환기 온도에 닿아야 천창이 열려요. 햇빛 센 오전엔 온도가 먼저 올라요.'
                : '게임에서: 빛이 강한 날은 천창이 일찍 열려 한낮 고온 시간이 줄어요. 재생 기록에 "햇빛이 강해 미리 환기"로 보여요. (얼마나 일찍 여는지는 게임 설정값)'}
            </T>
          </View>
          <T size={9.5} color={P.faint} style={{ marginTop: 6 }}>농사로 「스마트팜 고려사항」 · 농촌진흥청(2017. 12.) · 가격은 2025 ICT 기자재 단가집 중앙값</T>
        </View>
      ) : null}
    </View>
  );
}

export function EquipCards({ plan, setCtl, toggle, setHeat, setCurtain }: {
  plan: FarmPlan;
  setCtl: (c: Controller) => void;
  toggle: (k: EquipKey) => void;
  setHeat: (h: HeaterKind) => void;
  setCurtain: (c: CurtainKind) => void;
}) {
  'use no memo';
  const chip = (k: EquipKey): Chip => {
    const it = equipInfo(plan, k), on = plan.equip[k];
    return { label: it.name, sub: `${on ? '✓' : '+'} ${man(it.price ?? 0)}`, on, pick: () => toggle(k) };
  };
  const simple = plan.ctl === 'simple';
  const oil = oilHeaterInfo(plan), u = Math.ceil(plan.area / 1000);
  const hp = plan.heat === 'hp', hpOk = hp && hpSupported(plan);
  const heatTag = hp ? (hpOk ? '에너지 이용효율화 · 보조 60%' : '조건 안 맞아 지원 없음') : plan.heat === 'oil' ? '지원 제외 · 농기계 융자' : '';
  const heatTagC = hp && !hpOk ? P.bad : plan.heat === 'oil' ? P.cool : P.accent;
  const heatNote =
    plan.heat === null || plan.heat === 'none' ? '아직 안 골랐어요 · 토마토는 겨울에 난방 없이는 얼어서 둘 중 하나는 있어야 해요.'
        : plan.heat === 'oil' ? `장비 지원에서 빠져요. 농기계 구입 융자로 ${man(oil.loanCap ?? 0)}까지 빌릴 수 있어요. 실제 값은 더 들 수 있어요.`
          : hpOk ? `히트펌프는 정전에 대비한 보조 난방(온풍기 ${man(oil.price ?? 0)}, 지원 없음)이 함께 있어야 지원받아요.`
            : '히트펌프 지원은 보온커튼(2중 보온)이 있어야 해요. 보온커튼을 골라 주세요.';
  const pe1 = curtainInfo(plan, 'pe1'), peAl2 = curtainInfo(plan, 'peAl2');
  return (
    <View style={{ gap: 8, marginTop: 2 }}>
      <Section
        title="제어기" tag="ICT 스마트팜 시설보급 · 보조 55%" tagC={P.accent} cols={2}
        opts={[
          { label: '단순 (간편제어관리)', sub: '316만', on: simple, pick: () => setCtl('simple') },
          { label: '복합 환경관리', sub: '2,000만', on: !simple, pick: () => setCtl('complex') },
        ]}
        noteC={P.sub}
        note={simple
          ? '들어가는 것: 제어기 본체 + 원격 보기. 구동기 8~16채널을 설정값대로 켜고 끄기. 센서 구성은 모델마다 달라요 (단가집 단순환경제어기 14개 모델 중앙값)'
          : '들어가는 것: 안팎 센서(온습도·풍향·풍속 등)를 엮어 여러 장비를 함께 판단. PC·모바일 경고, 양액기 연동 모델도 있어요 (단가집 복합환경제어기 31개 모델 중앙값)'}>
        <ControllerExplain simple={simple} />
      </Section>
      <Section
        title="현대화 장비" tag="시설원예 현대화 · 보조 55%" tagC={P.accent} cols={3}
        opts={(['vent', 'fan', 'irr', 'co2', 'spray', 'cart'] as EquipKey[]).map(chip)}
        noteC={P.mute}
        note={`유동팬 대수는 [근거 확인 중] · 유동팬·CO2·방제기·운반차는 아직 게임 효과 없이 비용만 계산해요${plan.method === 'hydro' && plan.equip.irr ? ' · 배지·베드 가격은 근거 확인 중' : ''}`}
      />
      <Section
        title="보온커튼" tag="에너지 절감시설 · 보조 55%" tagC={P.accent} cols={3}
        opts={[
          { label: '없음', sub: '0원', on: plan.curtain === 'none', pick: () => setCurtain('none') },
          { label: '1층', sub: man(pe1.price ?? 0), on: plan.curtain === 'pe1', pick: () => setCurtain('pe1') },
          { label: '2층 (+알루미늄)', sub: man(peAl2.price ?? 0), on: plan.curtain === 'peAl2', pick: () => setCurtain('peAl2') },
        ]}
        noteC={P.mute}
        note={plan.curtain === 'none'
          ? '밤에 바깥이 10℃ 아래면 닫혀 난방비를 줄여요. 1층은 열 30%, 2층은 65%를 덜 잃어요 (농사로 피복자재별 열절감 표).'
          : `가격: 2024 시행지침 기준단가 다겹보온커튼 ㎡당 1.3만${plan.curtain === 'peAl2' ? ' + 알루미늄스크린 1.1만' : ''} · 난방비는 ${plan.curtain === 'pe1' ? 'PE 1층(열 절감 30%)' : 'PE+알루미늄 2층(65%)'} 값으로 계산`}
      />
      <Section
        title="난방기" tag={heatTag} tagC={heatTagC} cols={2}
        opts={[
          { label: '온풍기', sub: `등유 ${man(oil.price ?? 0)}`, on: plan.heat === 'oil', pick: () => setHeat('oil') },
          { label: '히트펌프', sub: `${man(2200 * u)} + 보조`, on: hp, pick: () => setHeat('hp') },
        ]}
        noteC={hp && !hpOk ? P.bad : P.sub}
        note={heatNote}
      />
    </View>
  );
}
