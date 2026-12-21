/**
 * "내 온실 들어가 보기" — 휴대폰 앱(iOS·Android)용 안내. 3D 화면은 웹에서만 열림(inside-screen.web.tsx)
 */
import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, Screen, T } from '../ui';

export default function InsideScreen() {
  return (
    <Screen footer={<Button label="돌아가기" onPress={() => (router.canGoBack() ? router.back() : router.replace('/setup'))} />}>
      <View style={{ padding: 20, gap: 6 }}>
        <T size={21} w="bold">내 온실 들어가 보기</T>
        <T size={14}>이 화면은 웹 버전에서 열 수 있어요.</T>
      </View>
    </Screen>
  );
}
