import {
  Overpass_400Regular,
  Overpass_600SemiBold,
  Overpass_700Bold,
  Overpass_800ExtraBold,
  useFonts,
} from "@expo-google-fonts/overpass";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ErrorBoundary, ToastProvider } from "../components";
import { SessionProvider, useSession } from "../features/session";
import { SyncProvider } from "../features/sync";
import { colors } from "../theme";

void SplashScreen.preventAutoHideAsync();

function AppNavigator({ fontsReady }: { fontsReady: boolean }) {
  const { ready } = useSession();

  useEffect(() => {
    if (fontsReady && ready) {
      void SplashScreen.hideAsync();
    }
  }, [fontsReady, ready]);

  if (!fontsReady || !ready) {
    return null;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.page },
      }}
    />
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Overpass_400Regular,
    Overpass_600SemiBold,
    Overpass_700Bold,
    Overpass_800ExtraBold,
  });

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <ErrorBoundary>
          <SessionProvider>
            <SyncProvider>
              <ToastProvider>
                <AppNavigator fontsReady={fontsLoaded || Boolean(fontError)} />
              </ToastProvider>
            </SyncProvider>
          </SessionProvider>
        </ErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
