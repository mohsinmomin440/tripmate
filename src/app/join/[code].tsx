import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AppText,
  Avatar,
  Button,
  Card,
  ErrorState,
  Field,
  Icon,
  ScreenHeader,
  Skeleton,
  useToast,
} from "../../components";
import {
  explainInviteError,
  parseInviteCode,
  type InvitePreview,
} from "../../core/invites";
import { formatDateRange } from "../../core/trips";
import { SignInButtons } from "../../features/auth/SignInButtons";
import type { Provider } from "../../features/auth/signIn";
import {
  fetchInvitePreview,
  joinTripWithInvite,
} from "../../features/people/inviteApi";
import { useSession } from "../../features/session";
import { useSync } from "../../features/sync";
import { colors, fonts, radius, spacing, touch } from "../../theme";

const NEW_PERSON_CHOICE = "__new__";

type PreviewResult = {
  code: string;
  preview: InvitePreview | null;
  error: string | null;
};

export default function JoinTripScreen() {
  const { code: rawParam } = useLocalSearchParams<{ code?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { mode, hasAccounts, userName, signIn, setPendingInviteCode } =
    useSession();
  const { isOnline, syncNow } = useSync();

  const initialCode = parseInviteCode(
    typeof rawParam === "string" && rawParam !== "enter" ? rawParam : "",
  );
  const [activeCode, setActiveCode] = useState<string | null>(initialCode);
  const [codeInput, setCodeInput] = useState(initialCode ?? "");
  const [codeError, setCodeError] = useState<string | undefined>();
  const [reloadNonce, setReloadNonce] = useState(0);

  const [result, setResult] = useState<PreviewResult | null>(null);
  const [selectedChoice, setSelectedChoice] =
    useState<string>(NEW_PERSON_CHOICE);
  const [newName, setNewName] = useState(userName ?? "");
  const [nameError, setNameError] = useState<string | undefined>();

  const [signInBusy, setSignInBusy] = useState<Provider | null>(null);
  const [signInError, setSignInError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeCode || mode !== "user" || !hasAccounts) return;
    let cancelled = false;

    async function load() {
      try {
        const preview = await fetchInvitePreview(activeCode as string);
        if (cancelled) return;
        setResult({
          code: activeCode as string,
          preview,
          error: preview ? null : "This invite link is invalid or has expired.",
        });
        if (preview && preview.free_people.length > 0) {
          setSelectedChoice(preview.free_people[0].id);
        } else {
          setSelectedChoice(NEW_PERSON_CHOICE);
        }
      } catch (err) {
        if (cancelled) return;
        setResult({
          code: activeCode as string,
          preview: null,
          error: explainInviteError(err),
        });
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [activeCode, mode, hasAccounts, reloadNonce]);

  const loadingPreview =
    Boolean(activeCode && mode === "user" && hasAccounts) &&
    result?.code !== activeCode;
  const activeResult = result?.code === activeCode ? result : null;
  const preview = activeResult?.preview ?? null;

  function handleCheckCode() {
    const parsed = parseInviteCode(codeInput);
    if (!parsed) {
      setCodeError(
        "Enter the 10-character invite code or paste the invite link.",
      );
      return;
    }
    setCodeError(undefined);
    setJoinError(null);
    setResult(null);
    setActiveCode(parsed);
  }

  async function handleSignInFirst(provider: Provider) {
    if (activeCode) {
      setPendingInviteCode(activeCode);
    }
    setSignInError(null);
    setSignInBusy(provider);
    try {
      const ok = await signIn(provider);
      if (ok && activeCode) {
        setPendingInviteCode(null);
        setResult(null);
        setReloadNonce((n) => n + 1);
      }
    } catch (err) {
      setSignInError(explainInviteError(err));
    } finally {
      setSignInBusy(null);
    }
  }

  async function handleJoin() {
    if (!activeCode || !preview) return;
    if (!isOnline) {
      setJoinError("Connect to the internet to join this trip.");
      return;
    }
    if (selectedChoice === NEW_PERSON_CHOICE) {
      const trimmed = newName.trim();
      if (!trimmed) {
        setNameError("Enter your name.");
        return;
      }
      if (trimmed.length > 40) {
        setNameError("Name must be 40 characters or fewer.");
        return;
      }
    }
    setNameError(undefined);
    setJoinError(null);
    setJoining(true);
    try {
      const joinedId = await joinTripWithInvite(
        activeCode,
        selectedChoice === NEW_PERSON_CHOICE
          ? { newName: newName.trim() }
          : { personId: selectedChoice },
      );
      setPendingInviteCode(null);
      await syncNow();
      toast.show(`Joined ${preview.name}.`);
      router.replace({
        pathname: "/trip/[id]",
        params: { id: joinedId },
      });
    } catch (err) {
      const msg = explainInviteError(err);
      setJoinError(msg);
      if (msg.toLowerCase().includes("already took")) {
        setResult(null);
        setReloadNonce((n) => n + 1);
      }
    } finally {
      setJoining(false);
    }
  }

  function handleTryAnother() {
    setPendingInviteCode(null);
    setActiveCode(null);
    setResult(null);
    setCodeInput("");
    setCodeError(undefined);
    setJoinError(null);
  }

  return (
    <View style={styles.root}>
      <ScreenHeader
        title="Join trip"
        onBack={() => {
          if (router.canGoBack()) {
            router.back();
          } else {
            router.replace("/");
          }
        }}
      />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.base },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {!activeCode ? (
          <Card style={styles.card}>
            <AppText variant="headline">Enter an invite code or link</AppText>
            <AppText variant="subhead" color={colors.muted}>
              Paste the TripMate invite link from a friend or type the
              10-character code.
            </AppText>
            <Field
              label="Invite code or link"
              placeholder="e.g. ABCD2345EF"
              value={codeInput}
              onChangeText={(text) => {
                setCodeInput(text);
                if (codeError) setCodeError(undefined);
              }}
              error={codeError}
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="go"
              onSubmitEditing={handleCheckCode}
            />
            <Button
              title="Continue"
              icon="arrow-forward"
              onPress={handleCheckCode}
            />
          </Card>
        ) : mode !== "user" ? (
          <Card style={styles.card}>
            <AppText variant="headline">Sign in to join</AppText>
            <AppText variant="subhead" color={colors.muted}>
              Invite code: {activeCode}
            </AppText>
            <AppText variant="body" color={colors.muted}>
              {hasAccounts
                ? "Sign in to preview this trip and pick your name. We will bring you right back here after sign-in."
                : "Sharing needs accounts, which are not set up in this build."}
            </AppText>
            {signInError ? (
              <ErrorState title="Sign-in unavailable" message={signInError} />
            ) : null}
            <SignInButtons busy={signInBusy} onPress={handleSignInFirst} />
            <Button
              title="Use another code"
              variant="outline"
              onPress={handleTryAnother}
            />
          </Card>
        ) : !hasAccounts ? (
          <Card style={styles.card}>
            <ErrorState
              title="Sharing not available"
              message="Accounts are not set up in this build, so trips cannot be shared."
            />
          </Card>
        ) : loadingPreview ? (
          <Card style={styles.card}>
            <Skeleton width="60%" height={24} />
            <Skeleton width="45%" height={18} />
            <Skeleton width="100%" height={48} />
          </Card>
        ) : activeResult?.error || !preview ? (
          <Card style={styles.card}>
            <ErrorState
              title="Invite unavailable"
              message={
                activeResult?.error ?? "This invite link is invalid or expired."
              }
              retryLabel="Retry"
              onRetry={() => {
                setResult(null);
                setReloadNonce((n) => n + 1);
              }}
            />
            <Button
              title="Enter another code"
              variant="outline"
              onPress={handleTryAnother}
            />
          </Card>
        ) : preview.joined ? (
          <Card style={styles.card}>
            <AppText variant="title">{preview.name}</AppText>
            <AppText variant="subhead" color={colors.muted}>
              {formatDateRange(preview.start_date, preview.end_date)}
            </AppText>
            <AppText variant="body" color={colors.good}>
              You are already part of this trip.
            </AppText>
            <Button
              title="Open trip"
              icon="luggage"
              onPress={async () => {
                await syncNow();
                router.replace({
                  pathname: "/trip/[id]",
                  params: { id: preview.trip_id },
                });
              }}
            />
          </Card>
        ) : (
          <View style={styles.stack}>
            <Card style={styles.card}>
              <AppText
                variant="caption"
                color={colors.board}
                style={styles.tag}
              >
                TRIP INVITE · {activeCode}
              </AppText>
              <AppText variant="title">{preview.name}</AppText>
              <View style={styles.metaRow}>
                <Icon name="calendar-today" size={16} color={colors.muted} />
                <AppText variant="subhead" color={colors.muted}>
                  {formatDateRange(preview.start_date, preview.end_date)}
                </AppText>
              </View>
            </Card>

            <Card style={styles.card}>
              <AppText variant="headline">Who are you on this trip?</AppText>
              <AppText variant="subhead" color={colors.muted}>
                {preview.free_people.length > 0
                  ? "Pick your name if someone already added it, or add yourself as a new person."
                  : "Enter your name so everyone on the trip knows who you are."}
              </AppText>

              <View style={styles.choiceList}>
                {preview.free_people.map((person) => {
                  const selected = selectedChoice === person.id;
                  return (
                    <Pressable
                      key={person.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      accessibilityLabel={`I am ${person.name}`}
                      onPress={() => {
                        setSelectedChoice(person.id);
                        setNameError(undefined);
                      }}
                      style={({ pressed }) => [
                        styles.choiceRow,
                        selected && styles.choiceSelected,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Avatar name={person.name} accent={selected} />
                      <AppText variant="headline" style={styles.choiceLabel}>
                        I am {person.name}
                      </AppText>
                      <Icon
                        name={
                          selected
                            ? "radio-button-checked"
                            : "radio-button-unchecked"
                        }
                        size={22}
                        color={selected ? colors.board : colors.muted}
                      />
                    </Pressable>
                  );
                })}

                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{
                    checked: selectedChoice === NEW_PERSON_CHOICE,
                  }}
                  accessibilityLabel="Add me as a new person"
                  onPress={() => setSelectedChoice(NEW_PERSON_CHOICE)}
                  style={({ pressed }) => [
                    styles.choiceRow,
                    selectedChoice === NEW_PERSON_CHOICE &&
                      styles.choiceSelected,
                    pressed && styles.pressed,
                  ]}
                >
                  <Icon
                    name="person-add"
                    size={22}
                    color={
                      selectedChoice === NEW_PERSON_CHOICE
                        ? colors.board
                        : colors.muted
                    }
                  />
                  <AppText variant="headline" style={styles.choiceLabel}>
                    Add me as a new person
                  </AppText>
                  <Icon
                    name={
                      selectedChoice === NEW_PERSON_CHOICE
                        ? "radio-button-checked"
                        : "radio-button-unchecked"
                    }
                    size={22}
                    color={
                      selectedChoice === NEW_PERSON_CHOICE
                        ? colors.board
                        : colors.muted
                    }
                  />
                </Pressable>
              </View>

              {selectedChoice === NEW_PERSON_CHOICE ? (
                <Field
                  label="Your name"
                  placeholder="e.g. Kabir"
                  value={newName}
                  onChangeText={(text) => {
                    setNewName(text);
                    if (nameError) setNameError(undefined);
                  }}
                  maxLength={40}
                  error={nameError}
                />
              ) : null}

              {joinError ? (
                <ErrorState title="Could not join" message={joinError} />
              ) : null}

              <Button
                title="Join trip"
                icon="group-add"
                busy={joining}
                onPress={handleJoin}
              />
              <Button
                title="Use another code"
                variant="outline"
                disabled={joining}
                onPress={handleTryAnother}
              />
            </Card>
          </View>
        )}
      </ScrollView>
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
  stack: {
    gap: spacing.base,
  },
  card: {
    gap: spacing.md,
  },
  tag: {
    fontFamily: fonts.bold,
    letterSpacing: 0.6,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  choiceList: {
    gap: spacing.sm,
  },
  choiceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: touch.min,
    padding: spacing.md,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  choiceSelected: {
    borderColor: colors.board,
    backgroundColor: colors.boardSoft,
  },
  choiceLabel: {
    flex: 1,
  },
  pressed: {
    opacity: 0.85,
  },
});
