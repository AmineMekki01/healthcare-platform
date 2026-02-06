import FontAwesome from '@expo/vector-icons/FontAwesome';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { Stack, usePathname, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import 'react-native-reanimated';
import { ActivityIndicator, Platform, View, useColorScheme as useRnColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from '@/shared/auth';
import { ChatProvider } from '@/features/chat';
import { ProfileProvider } from '@/features/profile';
import { initApiBaseUrl } from '@/lib/config';
import { initI18n } from '@/lib/i18n';

import '../global.css';

export {
  ErrorBoundary,
} from 'expo-router';

export const unstable_settings = {
  initialRouteName: 'index',
};

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
    ...FontAwesome.font,
  });
  const [i18nReady, setI18nReady] = useState(false);

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    let mounted = true;

    const run = async () => {
      if (!loaded) return;
      await initApiBaseUrl();
      await initI18n();
      if (!mounted) return;
      setI18nReady(true);
    };

    run();

    return () => {
      mounted = false;
    };
  }, [loaded]);

  useEffect(() => {
    if (loaded && i18nReady) {
      SplashScreen.hideAsync();
    }
  }, [i18nReady, loaded]);

  if (!loaded || !i18nReady) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' }}>
        <ActivityIndicator />
      </View>
    );
  }

  return <RootLayoutNav />;
}

function RootLayoutNav() {
  const rnScheme = useRnColorScheme();
  const colorScheme = Platform.OS === 'web' ? 'light' : rnScheme;

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <ProfileProvider>
            <ChatProvider>
              <AuthGate />
            </ChatProvider>
          </ProfileProvider>
        </ThemeProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

function AuthGate() {
  const { status, user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (status !== 'ready') return;

    const isPublic =
      pathname === '/' ||
      pathname === '/login' ||
      pathname === '/signup' ||
      pathname === '/request-demo' ||
      pathname === '/pricing';
    const isAuthScreen = pathname === '/login' || pathname === '/signup';

    if (!user && !isPublic) {
      router.replace('/');
      return;
    }

    if (user && Platform.OS !== 'web' && pathname === '/') {
      router.replace('/(tabs)/home' as any);
      return;
    }

    if (user && isAuthScreen) {
      if (Platform.OS === 'web') {
        router.replace('/');
      } else {
        router.replace('/(tabs)/home' as any);
      }
    }
  }, [pathname, router, status, user]);

  if (status !== 'ready') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' }}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="login" />
      <Stack.Screen name="signup" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="profile" />
      <Stack.Screen name="doctor-profile/[doctorId]" />
      <Stack.Screen name="modal" options={{ presentation: 'modal' }} />
    </Stack>
  );
}
