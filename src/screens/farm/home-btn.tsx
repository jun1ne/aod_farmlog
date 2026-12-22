/**
 * 진행 중 화면 위 "홈" 버튼 + 밝은·어두운 모드 버튼 (12-22 "진행 중에 홈 화면으로 가는 기능", "다른 화면들도 다크모드 변환"). 진행은 저장돼 있어 홈의 "이어서 운영하기"로 돌아옴.
 * 1주 재생 중간에 나가면 그 주는 아직 반영 전이라 다음에 그 주 설정부터 다시 함.
 */
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { P, T, ThemeToggle } from './ui';

export function HomeBtn() {
  'use no memo'; // 밝은·어두운 판 색(P)이 바뀌면 다시 그려야 해서 자동 캐시를 끔
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="홈으로"
      onPress={() => router.replace('/')}
      hitSlop={6}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: P.border2, backgroundColor: P.surface, opacity: pressed ? 0.7 : 1 })}>
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={P.text} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10" />
      </Svg>
      <T size={12} w="bold">홈</T>
    </Pressable>
    <ThemeToggle size={36} />
    </View>
  );
}
