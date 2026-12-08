import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import type { CardId, EffectId, EventKind } from '@/engine';

/**
 * 플레이 화면 "온실 안 지금" 장면 (담당: 최준원, 12-07 구성안 B안 · 02_기획/온실배경_구성안)
 *
 * 하늘·해·구름은 그 주 실제 날씨(위기 종류)라 무엇을 골라도 바뀌지 않고, 바뀌는 건 온실 안 설비뿐입니다.
 * - 환경 효과(카드 + 위기 선택, resolveEffects): 환기창, 차광막, 보온 커튼, 보광등, 포그, 난방기, 아랫잎 따기, 필름 닦기
 * - 행동 카드: 물 주기(점적 호스), 곁순 따기(바구니), 해충 방제(끈끈이 트랩), 병 방제(분무기와 약 안개)
 * 가운데 토마토는 renderPlant(TomatoPlant)로 얹습니다.
 */
export type SceneWeather = 'normal' | EventKind;

type Props = {
  weather: SceneWeather;
  effects: ReadonlySet<EffectId>;
  cards: readonly CardId[];
  /** 가운데에 얹을 작물 그림 (받는 값 = 그림 높이 px) */
  renderPlant?: (height: number) => React.ReactNode;
  /** 작물 그림 높이 (장면 높이 대비 비율) */
  plantScale?: number;
};

const W = 300;
const H = 190;
const SKY: Record<SceneWeather, string> = { normal: '#E7F0E0', heat: '#FBE1D3', cold: '#DCE7F3', humid: '#DDE4E6', dark: '#CFD3CB' };
const NIGHT_SKY = '#2E3A4A';
const FRAME = '#7C8B74';

/** 밤 장면: 보온 커튼·난방처럼 밤에 쓰는 것만 골랐을 때 */
function isNight(fx: ReadonlySet<EffectId>) {
  const nightOnly = fx.has('curtain') || fx.has('heater');
  const dayThing = fx.has('vent') || fx.has('ventMax') || fx.has('shade') || fx.has('fog') || fx.has('lighting') || fx.has('cleanFilm');
  return nightOnly && !dayThing;
}

export function GreenhouseScene({ weather, effects: fx, cards, renderPlant, plantScale = 0.62 }: Props) {
  const [width, setWidth] = useState(0);
  const night = isNight(fx);
  const sky = night ? NIGHT_SKY : SKY[weather];
  const vent = fx.has('vent') || fx.has('ventMax');
  const clean = fx.has('cleanFilm');
  const drip = cards.includes('water');
  const basket = cards.includes('prune') || fx.has('leafThin');
  const trap = cards.includes('pestControl');
  // 병 방제 카드는 서우님 확인 뒤 카드 목록에 추가 (그림은 미리 넣어 둠)
  const spray = cards.includes('fungicide');
  const height = (width * H) / W;

  return (
    <View
      style={[styles.box, { height: height || undefined, aspectRatio: width ? undefined : W / H }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="image"
      accessibilityLabel={sceneLabel(weather, night, fx, cards)}>
      {width > 0 ? (
        <>
          {/* 뒤: 하늘·온실·설비 */}
          <Svg width={width} height={height} viewBox={`0 0 ${W} ${H}`} style={StyleSheet.absoluteFill}>
            <Rect x={0} y={0} width={W} height={H} fill={sky} />
            {!night && (weather === 'normal' || (weather === 'dark' && clean)) ? <Circle cx={262} cy={26} r={11} fill="#F2C94C" /> : null}
            {!night && weather === 'heat' ? (
              <G>
                <Circle cx={262} cy={26} r={14} fill="#E8742F" />
                <Path d="M262 4v6M262 42v6M240 26h6M278 26h6M247 11l4 4M273 37l4 4M277 11l-4 4M251 37l-4 4" stroke="#D9482B" strokeWidth={2.5} strokeLinecap="round" />
              </G>
            ) : null}
            {night ? (
              <G>
                <Path d="M268 14a12 12 0 1 0 6 22a10 10 0 1 1 -6 -22z" fill="#F1E7C4" />
                <Circle cx={232} cy={18} r={1.4} fill="#F1E7C4" />
                <Circle cx={246} cy={40} r={1} fill="#F1E7C4" />
              </G>
            ) : null}
            {!night && weather === 'cold' ? <Path d="M262 12v28M250 19l24 14M274 19l-24 14" stroke="#5B86C0" strokeWidth={2.5} strokeLinecap="round" /> : null}
            {!night && weather === 'humid' ? (
              <G>
                <Ellipse cx={258} cy={24} rx={20} ry={10} fill="#9AA6AE" />
                <Path d="M248 38l-3 7M258 38l-3 7M268 38l-3 7" stroke="#2D5C99" strokeWidth={2} strokeLinecap="round" />
              </G>
            ) : null}
            {!night && weather === 'dark' && !clean ? (
              <G>
                <Circle cx={266} cy={24} r={9} fill="#E0CE8A" />
                <Ellipse cx={252} cy={28} rx={24} ry={11} fill="#8F948A" />
                <Ellipse cx={226} cy={20} rx={16} ry={8} fill="#A3A79E" />
              </G>
            ) : null}

            {/* 흙(물을 주면 짙어짐)과 온실 */}
            <Rect x={0} y={160} width={W} height={30} fill={drip ? '#8C6E4A' : '#B89B72'} />
            <Path
              d="M30 160 L30 82 Q150 8 270 82 L270 160 Z"
              fill="#FFFFFF"
              fillOpacity={night ? 0.18 : weather === 'dark' && !clean ? 0.15 : 0.4}
              stroke={FRAME}
              strokeWidth={3}
            />
            <Path d="M90 160V52M150 160V37M210 160V52" stroke={FRAME} strokeOpacity={0.25} strokeWidth={1.5} />

            {/* 위기 그대로일 때 보이는 것 (대응하면 사라짐) */}
            {weather === 'heat' && !fx.has('fog') && !fx.has('shade') ? (
              <Path d="M70 118q6 -6 0 -12q-6 -6 0 -12M232 118q6 -6 0 -12q-6 -6 0 -12M112 70q5 -5 0 -10M190 70q5 -5 0 -10" stroke="#E8742F" strokeWidth={2} fill="none" strokeLinecap="round" />
            ) : null}
            {weather === 'cold' && !fx.has('curtain') && !fx.has('heater') ? (
              <G fill="#FFFFFF">
                {[[45, 70, 2], [70, 52, 1.6], [104, 36, 2], [196, 34, 1.6], [232, 50, 2], [258, 70, 1.6], [36, 110, 1.6], [264, 118, 2]].map(([x, y, r]) => (
                  <Circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
                ))}
              </G>
            ) : null}
            {weather === 'humid' && !vent ? (
              <G fill="#2D5C99" fillOpacity={0.55}>
                {[[50, 68], [80, 48], [120, 32], [180, 30], [220, 44], [252, 64], [36, 100], [264, 104]].map(([x, y]) => (
                  <Path key={`${x}-${y}`} d={`M${x} ${y}q2 4 0 6q-2 -2 0 -6z`} />
                ))}
              </G>
            ) : null}

            {/* 필름 닦기 */}
            {clean ? <Path d="M74 46v8M70 50h8M150 18v8M146 22h8M228 46v8M224 50h8" stroke="#E8A33A" strokeWidth={2} strokeLinecap="round" /> : null}

            {/* 환기: 천창이 들리고 옆 창이 열리며 바람길 (최대 환기면 굵게) */}
            {vent ? (
              <G>
                <Path d="M150 37 L196 49 L202 30 L156 18 Z" fill="#DDE7EF" stroke={FRAME} strokeWidth={2} />
                <Rect x={30} y={118} width={8} height={24} fill={sky} />
                <Rect x={262} y={118} width={8} height={24} fill={sky} />
                <Circle cx={34} cy={116} r={4} fill="#BFC8B8" />
                <Circle cx={266} cy={116} r={4} fill="#BFC8B8" />
                <Path
                  d="M8 132 Q60 128 96 110 M292 132 Q240 128 204 110 M150 70 Q160 40 182 24"
                  stroke="#2D5C99"
                  strokeWidth={fx.has('ventMax') ? 3.5 : 2}
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray="6 5"
                />
                <Path d="M96 110l-8 0l4 -7z M204 110l8 0l-4 -7z M182 24l-2 8l-6 -5z" fill="#2D5C99" />
              </G>
            ) : null}

            {/* 보온 커튼: 지붕 아래와 양옆 벽 */}
            {fx.has('curtain') ? (
              <G>
                <Path
                  d="M34 66 Q46 72 58 66 Q70 72 82 66 Q94 72 106 66 Q118 72 130 66 Q142 72 154 66 Q166 72 178 66 Q190 72 202 66 Q214 72 226 66 Q238 72 250 66 Q258 70 266 66 L266 60 L34 60 Z"
                  fill="#E9DCC0"
                  stroke="#BFA97F"
                  strokeWidth={1.5}
                />
                <Rect x={32} y={66} width={7} height={92} fill="#E9DCC0" stroke="#BFA97F" strokeWidth={1} />
                <Rect x={261} y={66} width={7} height={92} fill="#E9DCC0" stroke="#BFA97F" strokeWidth={1} />
              </G>
            ) : null}

            {/* 차광막: 처마 높이 그물과 그늘 */}
            {fx.has('shade') ? (
              <G>
                <Path d="M40 100 L260 100 L232 160 L68 160 Z" fill="#2F3A2B" fillOpacity={0.08} />
                <Rect x={34} y={78} width={232} height={7} fill="#3F5A3A" fillOpacity={0.8} />
                <Path d="M42 78v7M58 78v7M74 78v7M90 78v7M106 78v7M122 78v7M138 78v7M154 78v7M170 78v7M186 78v7M202 78v7M218 78v7M234 78v7M250 78v7" stroke="#9DB394" strokeWidth={1} />
              </G>
            ) : null}

            {/* 보광등 */}
            {fx.has('lighting') ? (
              <G>
                <Path d="M86 88 L68 150 L104 150 Z M150 88 L132 150 L168 150 Z M214 88 L196 150 L232 150 Z" fill="#F2C94C" fillOpacity={0.35} />
                <Path d="M86 70v12M150 70v12M214 70v12" stroke="#5E6455" strokeWidth={1.5} />
                {[78, 142, 206].map((x) => (
                  <Rect key={x} x={x} y={82} width={16} height={6} rx={2} fill="#5E6455" />
                ))}
              </G>
            ) : null}

            {/* 포그: 분무관과 물방울 */}
            {fx.has('fog') ? (
              <G>
                <Path d="M44 94 H256" stroke="#7A7F74" strokeWidth={2.5} />
                {[70, 110, 150, 190, 230].map((x) => (
                  <Circle key={x} cx={x} cy={96} r={2.4} fill="#7A7F74" />
                ))}
                <G fill="#8DB4DE" fillOpacity={0.6}>
                  {[64, 104, 184, 224].map((x) => (
                    <G key={x}>
                      <Circle cx={x} cy={104} r={2} />
                      <Circle cx={x + 10} cy={110} r={2.5} />
                      <Circle cx={x + 2} cy={118} r={2} />
                      <Circle cx={x + 14} cy={124} r={1.6} />
                    </G>
                  ))}
                </G>
              </G>
            ) : null}

            {/* 난방기와 온풍 */}
            {fx.has('heater') ? (
              <G>
                <Rect x={40} y={136} width={30} height={22} rx={3} fill="#7A7F74" />
                <Circle cx={55} cy={147} r={6} fill="#E8742F" />
                <Path d="M70 152 H250" stroke="#C9BFA8" strokeWidth={5} strokeLinecap="round" />
                <Path d="M100 144q4 -5 0 -10M140 144q4 -5 0 -10M200 144q4 -5 0 -10M236 144q4 -5 0 -10" stroke="#E8742F" strokeWidth={2} fill="none" strokeLinecap="round" />
              </G>
            ) : null}

            {/* 해충 방제: 노란 끈끈이 트랩 */}
            {trap ? (
              <G>
                <Path d="M100 60v46M200 60v46" stroke="#8A8F86" strokeWidth={1} />
                <Rect x={93} y={106} width={14} height={18} rx={1.5} fill="#F2D33C" stroke="#C9A81D" />
                <Rect x={193} y={106} width={14} height={18} rx={1.5} fill="#F2D33C" stroke="#C9A81D" />
                <Circle cx={98} cy={112} r={1} fill="#3A2B20" />
                <Circle cx={102} cy={118} r={1} fill="#3A2B20" />
                <Circle cx={199} cy={113} r={1} fill="#3A2B20" />
              </G>
            ) : null}
          </Svg>

          {/* 가운데: 작물 */}
          <View style={[styles.plant, { height: height * plantScale, bottom: height * (30 / H) - 2 }]} pointerEvents="none">
            {renderPlant?.(height * plantScale)}
          </View>

          {/* 앞: 점적 호스·바구니 */}
          {drip || basket || spray ? (
            <Svg width={width} height={height} viewBox={`0 0 ${W} ${H}`} style={StyleSheet.absoluteFill} pointerEvents="none">
              {drip ? (
                <G>
                  <Path d="M36 158 H264" stroke="#2C2F28" strokeWidth={2.5} />
                  <Path d="M100 162q2 4 0 6q-2 -2 0 -6z M150 162q2 4 0 6q-2 -2 0 -6z M200 162q2 4 0 6q-2 -2 0 -6z" fill="#2F6FB3" />
                </G>
              ) : null}
              {spray ? (
                <G>
                  {/* 병 방제: 분무기 통과 노즐, 잎에 닿는 약 안개 */}
                  <Rect x={196} y={128} width={16} height={24} rx={4} fill="#5B8FB9" stroke="#3D6B8F" strokeWidth={1.2} />
                  <Rect x={200} y={124} width={8} height={5} rx={1.5} fill="#3D6B8F" />
                  <Path d="M204 124 Q202 112 180 112" stroke="#3D6B8F" strokeWidth={2} fill="none" strokeLinecap="round" />
                  <G fill="#9FC6E6" fillOpacity={0.75}>
                    <Circle cx={174} cy={110} r={2.2} />
                    <Circle cx={168} cy={114} r={2.6} />
                    <Circle cx={170} cy={106} r={1.8} />
                    <Circle cx={162} cy={110} r={2} />
                    <Circle cx={164} cy={118} r={1.6} />
                  </G>
                </G>
              ) : null}
              {basket ? (
                <G>
                  <Path d="M216 146 h30 l-4 14 h-22 z" fill="#B7781B" />
                  <Path d="M222 146 q4 -10 10 -8 M232 146 q2 -9 9 -10 M226 146 q-2 -8 3 -12" stroke="#4E9A44" strokeWidth={3} fill="none" strokeLinecap="round" />
                </G>
              ) : null}
            </Svg>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const EFFECT_NAME: Partial<Record<EffectId, string>> = {
  vent: '환기창 열림',
  ventMax: '환기창 활짝',
  shade: '차광막',
  curtain: '보온 커튼',
  lighting: '보광등',
  fog: '포그 분무',
  heater: '난방기',
  leafThin: '아랫잎 따기',
  cleanFilm: '필름 닦기',
};
const WEATHER_NAME: Record<SceneWeather, string> = { normal: '보통 날씨', heat: '폭염', cold: '추위', humid: '비·고습', dark: '흐림' };

/** 화면 읽기용 설명 */
function sceneLabel(weather: SceneWeather, night: boolean, fx: ReadonlySet<EffectId>, cards: readonly CardId[]) {
  const things = [...fx].map((e) => EFFECT_NAME[e]).filter(Boolean) as string[];
  if (cards.includes('water')) things.push('물 주기');
  if (cards.includes('prune')) things.push('곁순 따기');
  if (cards.includes('pestControl')) things.push('끈끈이 트랩');
  if (cards.includes('fungicide')) things.push('약 뿌리기');
  return `온실 장면: ${WEATHER_NAME[weather]}${night ? ' 밤' : ''}${things.length ? `, ${things.join(', ')}` : ', 설비 없음'}`;
}

const styles = StyleSheet.create({
  box: { width: '100%', borderRadius: 12, overflow: 'hidden', backgroundColor: '#F4F1E6' },
  plant: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'flex-end' },
});
