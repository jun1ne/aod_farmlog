import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  Chip,
  Divider,
  Screen,
  Segmented,
  Tag,
  TextField,
  WeatherIcon,
  WeatherLabel,
} from '@/components/ui';
import { Colors, LevelStyle, Spacing } from '@/constants/theme';

/** 공통 부품 모양을 한눈에 보는 화면 (개발용) */
export default function DesignPreviewScreen() {
  const [member, setMember] = useState('전체');
  const [conds, setConds] = useState({ baby: true, wheel: false });
  const [area, setArea] = useState<'우리 동네' | '아버지 동네'>('우리 동네');

  return (
    <Screen withTabs={false} eyebrow="개발용 화면" subtitle="모든 화면은 아래 부품으로 만듭니다. 색·크기는 constants/theme.ts">
      <AppText variant="section">글자 (AppText)</AppText>
      <Card>
        <AppText variant="display">display 24 · 예보 큰 제목</AppText>
        <AppText variant="title">title 22 · 화면 제목</AppText>
        <AppText variant="cardTitle">cardTitle 17 · 할머니 · 경기</AppText>
        <AppText variant="section">section 15 · 다가오는 일정</AppText>
        <AppText variant="eyebrow">eyebrow 13 · 가족 건강 캘린더</AppText>
        <AppText>body 14 · 예년 이맘때 65세 이상 독감 검출률이 올라요</AppText>
        <AppText variant="label">label 12 · 부르는 이름</AppText>
        <AppText variant="caption">caption 12 · 진단이 아닌 안내 정보예요</AppText>
        <AppText variant="tiny">tiny 11 · 근거 데이터 기준일</AppText>
      </Card>

      <AppText variant="section">색</AppText>
      <Card>
        <View style={styles.row}>
          {(['primary', 'primaryDark', 'primarySoft', 'parent', 'parentSoft', 'danger', 'background', 'border'] as const).map(
            (name) => (
              <View key={name} style={styles.swatchWrap}>
                <View style={[styles.swatch, { backgroundColor: Colors[name] }]} />
                <AppText variant="tiny">{name}</AppText>
              </View>
            ),
          )}
        </View>
      </Card>

      <AppText variant="section">예보 카드 (Card raised + WeatherIcon)</AppText>
      <Card raised>
        <View style={styles.weatherHead}>
          <WeatherIcon level="warning" size={44} />
          <View style={styles.flex}>
            <AppText variant="cardTitle">
              둘째 <AppText variant="cardTitle" weight="medium" color="textSecondary">· 2세</AppText>
            </AppText>
            <AppText variant="caption" weight="bold" style={{ color: LevelStyle.warning.text }}>
              백일해 경보
            </AppText>
          </View>
        </View>
        <AppText>백일해가 전국에서 늘고 있어요</AppText>
        <View style={styles.between}>
          <AppText weight="bold" color="primary">접종 기록 확인하기 →</AppText>
          <Button variant="soft" label="접종 병원" />
        </View>
      </Card>
      <AppText variant="caption">날씨 아이콘 (경보 번개 구름 · 주의 구름 · 맑음 해)</AppText>
      <View style={styles.row}>
        <WeatherIcon level="warning" size={56} />
        <WeatherIcon level="caution" size={56} />
        <WeatherIcon level="clear" size={56} />
        <WeatherIcon level="warning" />
        <WeatherIcon level="caution" />
        <WeatherIcon level="clear" />
      </View>
      <View style={styles.row}>
        <WeatherLabel level="clear" />
        <WeatherLabel level="caution" />
        <WeatherLabel level="warning" />
      </View>

      <AppText variant="section">버튼 (Button)</AppText>
      <Button label="백분위 보기" />
      <Button variant="outline" label="+ 이 구성원 추가" />
      <Button large label="다 했어요, 예보 보기" />
      <Button spread label="독감 주의 주간, 덜 붐비는 야외 나들이" trailing={<AppText color="onPrimary">›</AppText>} />

      <AppText variant="section">고르기 (Chip · Segmented)</AppText>
      <View style={styles.row}>
        {['전체', '할머니', '아버지', '첫째', '둘째'].map((name) => (
          <Chip key={name} label={name} selected={member === name} onPress={() => setMember(name)} />
        ))}
      </View>
      <View style={styles.row}>
        <Chip look="solid" label="아기 동반" selected={conds.baby} onPress={() => setConds({ ...conds, baby: !conds.baby })} />
        <Chip look="solid" label="휠체어 필요" selected={conds.wheel} onPress={() => setConds({ ...conds, wheel: !conds.wheel })} />
        <Chip look="dark" label="지도 필터" selected />
        <Chip label="첫째 · 대상 아님" disabled />
      </View>
      <Segmented accessibilityLabel="지역" options={['우리 동네', '아버지 동네'] as const} value={area} onChange={setArea} />

      <AppText variant="section">꼬리표 (Tag)</AppText>
      <View style={styles.row}>
        <Tag label="어린이 접종 위탁" />
        <Tag tone="parent" label="공공심야약국" />
        <Tag tone="danger" label="실시간 가용 병상 3석" />
        <Tag tone="neutral" label="실내" />
        <Tag tone="outline" label="수유실" />
      </View>

      <AppText variant="section">입력칸 (TextField)</AppText>
      <Card>
        <TextField label="부르는 이름" placeholder="예: 둘째" />
        <Divider />
        <TextField label="키 (cm)" placeholder="예: 88.0" keyboardType="decimal-pad" />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    alignItems: 'center',
  },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  weatherHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  flex: {
    flex: 1,
  },
  swatchWrap: {
    alignItems: 'center',
    gap: Spacing.xxs,
  },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
  },
});
