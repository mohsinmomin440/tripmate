import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AppText,
  Button,
  ErrorState,
  Icon,
  type IconName,
} from "../../components";
import { colors, fonts, gradients, radius, spacing } from "../../theme";
import { SignInButtons } from "../auth/SignInButtons";
import type { Provider } from "../auth/signIn";
import { useSession } from "../session";

const SIGN_ROWS: { icon: IconName; text: string }[] = [
  { icon: "arrow-upward", text: "Plan every day" },
  { icon: "turn-right", text: "See the route on a map" },
  { icon: "call-split", text: "Split the expenses" },
];

function RoadSign() {
  return (
    <View style={styles.sign}>
      <View style={styles.brand}>
        <Image
          source={require("../../../assets/logo/logo.png")}
          style={styles.logo}
        />
        <AppText style={styles.title}>TripMate</AppText>
      </View>
      <View style={styles.signRule} />
      {SIGN_ROWS.map((row) => (
        <View key={row.text} style={styles.signRow}>
          <Icon name={row.icon} size={24} color={colors.marigold} />
          <AppText variant="headline" style={styles.signText}>
            {row.text}
          </AppText>
        </View>
      ))}
    </View>
  );
}

export function EntryScreen() {
  const { enterAsGuest, signIn } = useSession();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState<Provider | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSignIn(provider: Provider) {
    setError(null);
    setBusy(provider);
    try {
      await signIn(provider);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not sign in.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={[
          styles.container,
          {
            paddingTop: insets.top + spacing.xl,
            paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.base,
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.hero}>
          <RoadSign />
          <AppText variant="body" color={colors.boardFaint}>
            Plan a trip with friends. It works without internet too.
          </AppText>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <ErrorState title="Sign-in unavailable" message={error} />
          </View>
        ) : null}

        <View style={styles.actions}>
          <SignInButtons busy={busy} onPress={handleSignIn} />
          <Button
            title="Continue as guest"
            variant="onBoard"
            icon="person-outline"
            disabled={busy !== null}
            onPress={enterAsGuest}
          />
          <AppText
            variant="caption"
            color={colors.boardFaint}
            style={styles.hint}
          >
            Trips stay on this phone. You can sign in later.
          </AppText>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundImage: gradients.board,
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    justifyContent: "space-between",
    gap: spacing.xl,
  },
  hero: {
    gap: spacing.lg,
  },
  sign: {
    borderWidth: 3,
    borderColor: colors.onAccent,
    borderRadius: radius.sheet,
    padding: spacing.lg,
    gap: spacing.md,
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  logo: {
    width: 60,
    height: 60,
  },
  title: {
    flexShrink: 1,
    fontFamily: fonts.heavy,
    fontSize: 46,
    lineHeight: 56,
    color: colors.onAccent,
  },
  signRule: {
    height: 3,
    marginHorizontal: -spacing.lg,
    marginBottom: spacing.xs,
    backgroundColor: colors.onAccent,
  },
  signRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  signText: {
    flex: 1,
    color: colors.onAccent,
  },
  errorBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
  },
  actions: {
    gap: spacing.md,
  },
  hint: {
    textAlign: "center",
    paddingHorizontal: spacing.base,
  },
});
