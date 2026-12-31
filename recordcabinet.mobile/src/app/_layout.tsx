import { JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono/500Medium';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { Syne_800ExtraBold } from '@expo-google-fonts/syne/800ExtraBold';
import { useFonts } from 'expo-font';
import { SplashScreen, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Button, EmptyState } from '@/components/ui';
import { CabinetProvider } from '@/lib/cabinet';
import { FriendsProvider } from '@/lib/friends';
import { ListeningProvider } from '@/lib/listening';
import { SessionProvider, useSession } from '@/lib/session';
import { colors } from '@/lib/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, fontError] = useFonts({
    JetBrainsMono_500Medium,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_700Bold,
    Syne_800ExtraBold,
  });

  return (
    <SessionProvider>
      <StatusBar style="light" />
      <RootNavigator fontsReady={loaded || !!fontError} />
    </SessionProvider>
  );
}

function RootNavigator({ fontsReady }: { fontsReady: boolean }) {
  const { state } = useSession();
  const ready = fontsReady && state.status !== 'loading';

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  if (state.status === 'offline') return <Offline />;

  const signedIn = state.status === 'signedIn';
  const screens = (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="record/[id]" />
        <Stack.Screen name="friends" />
        <Stack.Screen name="friend/[userName]" />
        <Stack.Screen name="discogs" />
        <Stack.Screen name="listening" />
        <Stack.Screen name="calendar" />
        <Stack.Screen name="taste" />
        <Stack.Screen name="log" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="edit" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="look" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="scan" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ animation: 'fade' }} />
      </Stack.Protected>
    </Stack>
  );

  // The key gives each account fresh data
  return signedIn ? (
    <CabinetProvider key={state.user.id}>
      <FriendsProvider>
        <ListeningProvider>{screens}</ListeningProvider>
      </FriendsProvider>
    </CabinetProvider>
  ) : (
    screens
  );
}

function Offline() {
  const { restore } = useSession();
  const [busy, setBusy] = useState(false);

  async function retry() {
    setBusy(true);
    await restore();
    setBusy(false);
  }

  return (
    <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.canvas }}>
      <EmptyState
        icon="cloud-offline-outline"
        title="Can't reach your cabinet"
        body="You're still signed in. Check your connection and try again."
      >
        <Button label="Try again" busy={busy} onPress={retry} style={{ marginTop: 10, minWidth: 150 }} />
      </EmptyState>
    </View>
  );
}
