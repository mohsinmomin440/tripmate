import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { useState, useSyncExternalStore } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AppText,
  Button,
  Card,
  Dialog,
  ErrorState,
  Field,
  Icon,
  ScreenHeader,
  Sheet,
  useToast,
} from "../components";
import type { Kind, Rows } from "../core/rows";
import {
  describeFailedRow,
  explainSyncError,
  syncStatusText,
} from "../core/syncMessages";
import { SignInButtons } from "../features/auth/SignInButtons";
import { providerLabel, type Provider } from "../features/auth/signIn";
import { useSession } from "../features/session";
import { useStoreQueueCounts, useSync } from "../features/sync";
import { colors, fonts, radius, spacing } from "../theme";

const NOOP_SUBSCRIBE = () => () => {};

export default function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const {
    mode,
    userName,
    store,
    signIn,
    signOut,
    deleteAccount,
    pendingChangesCount,
  } = useSession();
  const { syncing, isOnline, lastError, syncNow } = useSync();
  const counts = useStoreQueueCounts();
  useSyncExternalStore(store ? store.subscribe : NOOP_SUBSCRIBE, () =>
    store ? store.failed() : 0,
  );

  const account = providerLabel();
  const [busy, setBusy] = useState<Provider | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signOutDialog, setSignOutDialog] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const version = Constants.expoConfig?.version ?? "1.0.0";
  const failedRows = store && mode === "user" ? store.failedRows() : [];
  const statusLabel = syncStatusText({
    mode,
    isOnline,
    syncing,
    waitingCount: counts.waiting,
    failedCount: counts.failed,
  });

  async function handleSignIn(provider: Provider) {
    setError(null);
    setBusy(provider);
    try {
      const ok = await signIn(provider);
      if (ok) router.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not sign in.");
    } finally {
      setBusy(null);
    }
  }

  async function handleSignOutRequest() {
    if (mode === "user" && pendingChangesCount() > 0) {
      setSignOutDialog(true);
      return;
    }
    await signOut();
    router.replace("/");
  }

  async function handleSyncBeforeSignOut() {
    setSignOutDialog(false);
    await syncNow();
    if (pendingChangesCount() === 0) {
      await signOut();
      router.replace("/");
      return;
    }
    toast.show(
      "Some changes are still unsent. Review them before signing out.",
    );
  }

  function handleEditFailed(kind: Kind, data: Rows[Kind]) {
    switch (kind) {
      case "trips":
        router.push({ pathname: "/trip/[id]/edit", params: { id: data.id } });
        return;
      case "stops": {
        const stop = data as Rows["stops"];
        router.push({
          pathname: "/stop/edit",
          params: { tripId: stop.trip_id, stopId: stop.id },
        });
        return;
      }
      case "expenses": {
        const exp = data as Rows["expenses"];
        router.push({
          pathname: "/expense/edit",
          params: { tripId: exp.trip_id, expenseId: exp.id },
        });
        return;
      }
      case "people": {
        const person = data as Rows["people"];
        router.push({
          pathname: "/trip/[id]/(tabs)/people",
          params: { id: person.trip_id },
        });
        return;
      }
    }
  }

  function handleDiscardFailed(kind: Kind, id: string) {
    if (!store) return;
    store.batch(() => {
      store.discard(kind, id);
    });
    toast.show("Discarded local change.");
  }

  async function handleConfirmDeleteAccount() {
    if (deleteText.trim() !== "DELETE") return;
    if (!isOnline) {
      setDeleteError("Connect to the internet before deleting your account.");
      return;
    }
    setDeleteError(null);
    setDeleteBusy(true);
    try {
      if (!(await deleteAccount())) return;
      setDeleteOpen(false);
      toast.show("Account deleted.");
      router.replace("/");
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : "Could not delete account.",
      );
    } finally {
      setDeleteBusy(false);
    }
  }

  const syncIcon =
    mode !== "user"
      ? "smartphone"
      : counts.failed > 0
        ? "error-outline"
        : !isOnline
          ? "cloud-off"
          : syncing
            ? "sync"
            : "cloud-done";

  const syncIconColor =
    counts.failed > 0
      ? colors.danger
      : !isOnline
        ? colors.muted
        : mode === "user"
          ? colors.good
          : colors.muted;

  return (
    <View style={styles.root}>
      <ScreenHeader title="Settings" onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.base },
        ]}
      >
        <Card style={styles.card}>
          <AppText variant="headline">Account</AppText>
          <AppText variant="subhead" color={colors.muted}>
            {mode === "user"
              ? `Signed in${account ? ` with ${account}` : ""}${userName ? ` as ${userName}` : ""}`
              : "Guest mode — trips are stored on this phone only."}
          </AppText>
          {error ? <ErrorState title="Sign-in error" message={error} /> : null}
          {mode === "guest" ? (
            <SignInButtons busy={busy} onPress={handleSignIn} />
          ) : null}
          {mode ? (
            <Button
              title={mode === "guest" ? "Switch mode" : "Sign out"}
              variant="outline"
              icon="logout"
              onPress={handleSignOutRequest}
            />
          ) : null}
        </Card>

        <Card style={styles.card}>
          <AppText variant="headline">Sync</AppText>
          <View style={styles.statusRow}>
            <Icon name={syncIcon} size={20} color={syncIconColor} />
            <AppText
              variant="subhead"
              color={counts.failed > 0 ? colors.danger : colors.ink}
              style={styles.statusLabel}
            >
              {statusLabel}
            </AppText>
          </View>
          {mode === "user" && lastError ? (
            <AppText variant="caption" color={colors.danger}>
              {explainSyncError(lastError)}
            </AppText>
          ) : null}
          {mode === "user" ? (
            <Button
              title="Sync now"
              variant="outline"
              icon="sync"
              busy={syncing}
              onPress={() => {
                void syncNow();
              }}
            />
          ) : null}
        </Card>

        {failedRows.length > 0 ? (
          <Card style={styles.card}>
            <AppText variant="headline" color={colors.danger}>
              Failed changes
            </AppText>
            <AppText variant="subhead" color={colors.muted}>
              The server refused these edits. Fix the edit or discard it to
              restore the saved copy.
            </AppText>
            <View style={styles.failedList}>
              {failedRows.map(({ kind, entry }) => (
                <View
                  key={`${kind}:${entry.data.id}`}
                  style={styles.failedItem}
                >
                  <AppText variant="headline">
                    {describeFailedRow(kind, entry.data)}
                  </AppText>
                  <AppText variant="caption" color={colors.danger}>
                    {explainSyncError(entry.error)}
                  </AppText>
                  <View style={styles.failedActions}>
                    <Button
                      title="Edit"
                      variant="outline"
                      onPress={() => handleEditFailed(kind, entry.data)}
                      style={styles.failedBtn}
                    />
                    <Button
                      title="Discard"
                      variant="dangerQuiet"
                      onPress={() => handleDiscardFailed(kind, entry.data.id)}
                      style={styles.failedBtn}
                    />
                  </View>
                </View>
              ))}
            </View>
          </Card>
        ) : null}

        {mode === "user" ? (
          <Card style={styles.card}>
            <AppText variant="headline" color={colors.danger}>
              Delete account
            </AppText>
            <AppText variant="subhead" color={colors.muted}>
              Permanently deletes your account and all trips you own. In trips
              created by others, your name and past expenses stay, and your
              account link is removed.
            </AppText>
            <Button
              title="Delete account"
              variant="dangerQuiet"
              icon="delete-forever"
              onPress={() => {
                setDeleteText("");
                setDeleteError(null);
                setDeleteOpen(true);
              }}
            />
          </Card>
        ) : null}

        <Card style={styles.card}>
          <AppText variant="headline">About TripMate</AppText>
          <AppText variant="subhead" color={colors.muted}>
            Version {version}
          </AppText>
          <AppText variant="caption" color={colors.muted} selectable>
            Map data © OpenStreetMap contributors. Map tiles by OpenFreeMap.
            Place search by Photon. Driving routes by OSRM. Weather forecast by
            Open-Meteo.
          </AppText>
        </Card>
      </ScrollView>

      <Dialog
        visible={signOutDialog}
        title="Unsent changes"
        message={`You have ${pendingChangesCount()} unsent changes on this phone. Sync now before signing out, or leave them saved in your account file until you sign in again.`}
        onDismiss={() => setSignOutDialog(false)}
        actions={[
          {
            label: "Sync now",
            variant: "main",
            onPress: handleSyncBeforeSignOut,
          },
          {
            label: "Sign out anyway",
            variant: "danger",
            onPress: async () => {
              setSignOutDialog(false);
              await signOut();
              router.replace("/");
            },
          },
          {
            label: "Cancel",
            variant: "outline",
            onPress: () => setSignOutDialog(false),
          },
        ]}
      />

      <Sheet
        visible={deleteOpen}
        title="Delete account?"
        onClose={() => {
          if (!deleteBusy) setDeleteOpen(false);
        }}
      >
        <AppText variant="body" color={colors.muted}>
          This cannot be undone. Every trip you own will be permanently deleted.
          Type DELETE below to confirm. You then sign in once more.
        </AppText>
        <Field
          label="Type DELETE to confirm"
          placeholder="DELETE"
          value={deleteText}
          onChangeText={setDeleteText}
          autoCapitalize="characters"
          autoCorrect={false}
          error={deleteError ?? undefined}
        />
        <Button
          title="Delete my account"
          variant="danger"
          busy={deleteBusy}
          disabled={deleteText.trim() !== "DELETE" || deleteBusy}
          onPress={handleConfirmDeleteAccount}
        />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.page,
  },
  content: {
    padding: spacing.base,
    gap: spacing.base,
  },
  card: {
    gap: spacing.md,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  statusLabel: {
    fontFamily: fonts.semiBold,
  },
  failedList: {
    gap: spacing.md,
  },
  failedItem: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.card,
    backgroundColor: colors.dangerSoft,
  },
  failedActions: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  failedBtn: {
    flex: 1,
  },
});
