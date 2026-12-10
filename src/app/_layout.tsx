import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { startSync } from '@/sync';
import { useTheme } from '@/theme/useTheme';

export const unstable_settings = { initialRouteName: 'index' };

export default function RootLayout() {
  const t = useTheme();
  useEffect(() => startSync(), []);

  const navTheme = {
    ...(t.dark ? DarkTheme : DefaultTheme),
    colors: {
      ...(t.dark ? DarkTheme : DefaultTheme).colors,
      background: t.background,
      card: t.surface,
      text: t.text,
      border: t.border,
      primary: t.primary,
    },
  };

  return (
    <ErrorBoundary feature="the app">
      <ThemeProvider value={navTheme}>
        <StatusBar style={t.dark ? 'light' : 'dark'} />
        <Stack
          screenOptions={{
            headerTransparent: false,
            headerStyle: { backgroundColor: t.surface },
            headerShadowVisible: true,
          }}
        >
          <Stack.Screen name="index" options={{ title: 'Dog Breeds' }} />
          <Stack.Screen name="breed/[id]" options={{ title: '', headerBackTitle: 'Breeds' }} />
          <Stack.Screen name="filters" options={{ presentation: 'modal', title: 'Filters' }} />
        </Stack>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
