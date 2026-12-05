import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { AuthProvider, useAuth } from '@/lib/auth';
import { isConfigured } from '@/lib/supabase';
import { colors, font } from '@/lib/theme';

SplashScreen.preventAutoHideAsync();

/** Screens anyone can open without signing in. */
const PUBLIC = new Set(['welcome', 'sign-in', 'sign-up', 'setup-needed', 'invite', 'about']);

function Guard() {
  const { loading, session } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const first = segments[0] ?? '';

  useEffect(() => {
    if (loading) return;
    SplashScreen.hideAsync();
    if (!isConfigured) {
      if (first !== 'setup-needed') router.replace('/setup-needed');
      return;
    }
    if (!session && !PUBLIC.has(first)) router.replace('/welcome');
  }, [loading, session, first, router]);

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.brand,
        headerTitleStyle: { fontFamily: font, fontWeight: '600', color: colors.text },
        contentStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
      }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
      <Stack.Screen name="dashboard" options={{ title: 'PricePact', headerBackVisible: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <Guard />
    </AuthProvider>
  );
}
