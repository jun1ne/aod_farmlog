import {
  IBMPlexSansKR_400Regular,
  IBMPlexSansKR_500Medium,
  IBMPlexSansKR_600SemiBold,
  IBMPlexSansKR_700Bold,
  useFonts,
} from '@expo-google-fonts/ibm-plex-sans-kr';
import { DefaultTheme, Stack, ThemeProvider, type Theme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Colors, FontFamily } from '@/constants/theme';
import { GameProvider } from '@/screens/game-store';
import { FarmProvider } from '@/sim/store';

SplashScreen.preventAutoHideAsync();

/** 화면 전환·헤더에 쓰이는 기본 색을 앱 색으로 맞춤 */
const navTheme: Theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: Colors.primary,
    background: Colors.background,
    card: Colors.surface,
    text: Colors.text,
    border: Colors.border,
  },
};

export default function RootLayout() {
  const [loaded, error] = useFonts({
    IBMPlexSansKR_400Regular,
    IBMPlexSansKR_500Medium,
    IBMPlexSansKR_600SemiBold,
    IBMPlexSansKR_700Bold,
  });

  useEffect(() => {
    if (loaded || error) {
      SplashScreen.hideAsync();
    }
  }, [loaded, error]);

  if (!loaded && !error) {
    return null;
  }

  return (
    // 끌기 같은 손가락 동작(제스처)을 쓰려면 앱 전체를 감싸야 함
    <GestureHandlerRootView style={{ flex: 1 }}>
    <GameProvider>
    <FarmProvider>
      <ThemeProvider value={navTheme}>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerBackButtonDisplayMode: 'minimal',
            headerTintColor: Colors.primary,
            headerStyle: { backgroundColor: Colors.background },
            headerShadowVisible: false,
            headerTitleStyle: {
              fontFamily: FontFamily.bold,
              color: Colors.text,
            },
            contentStyle: { backgroundColor: Colors.background },
          }}>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="farm-design" options={{ headerShown: false }} />
          <Stack.Screen name="rent-pick" options={{ headerShown: false }} />
          <Stack.Screen name="setup" options={{ headerShown: false }} />
          <Stack.Screen name="inside" options={{ headerShown: false, gestureEnabled: false }} />
          <Stack.Screen name="replay" options={{ headerShown: false, gestureEnabled: false }} />
          <Stack.Screen name="report" options={{ headerShown: false }} />
          <Stack.Screen name="next" options={{ headerShown: false }} />
          <Stack.Screen name="play" options={{ headerShown: false }} />
          <Stack.Screen name="event" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
          <Stack.Screen name="result" options={{ headerShown: false, gestureEnabled: false }} />
          <Stack.Screen name="dex" options={{ headerShown: false }} />
          <Stack.Screen name="records" options={{ headerShown: false }} />
          <Stack.Screen name="design" options={{ title: '디자인 부품' }} />
        </Stack>
      </ThemeProvider>
    </FarmProvider>
    </GameProvider>
    </GestureHandlerRootView>
  );
}
