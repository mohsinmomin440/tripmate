import * as Crypto from "expo-crypto";
import { useRouter } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, Share, StyleSheet, View } from "react-native";
import {
  AppText,
  Avatar,
  Button,
  Card,
  Dialog,
  Field,
  Icon,
  IconButton,
  Sheet,
  useToast,
  useTabBarSpace,
} from "../../components";
import { expensesUsingPerson } from "../../core/expenses";
import {
  buildInviteShareMessage,
  explainInviteError,
} from "../../core/invites";
import type { Rows } from "../../core/rows";
import { colors, fonts, radius, spacing, touch } from "../../theme";
import { useRows, useSession, useStore } from "../session";
import { useSync } from "../sync";
import { useTripContext } from "../trips/TripContext";
import { createTripInvite } from "./inviteApi";

export function PeopleScreen() {
  const tabBarSpace = useTabBarSpace();
  const router = useRouter();
  const toast = useToast();
  const store = useStore();
  const { mode, hasSupabase } = useSession();
  const { isOnline, syncNow } = useSync();
  const { trip, isOwner, myPersonId } = useTripContext();
  const people = useRows("people", trip.id);
  const expenses = useRows("expenses", trip.id);

  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [nameError, setNameError] = useState<string | undefined>();

  const [selectedPerson, setSelectedPerson] = useState<Rows["people"] | null>(
    null,
  );
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameText, setRenameText] = useState("");
  const [renameError, setRenameError] = useState<string | undefined>();
  const [blockedInfo, setBlockedInfo] = useState<{
    name: string;
    titles: string[];
  } | null>(null);
  const [leaveTarget, setLeaveTarget] = useState<Rows["people"] | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteInfo, setInviteInfo] = useState<string | null>(null);

  const sortedPeople = [...people].sort((a, b) => {
    if (a.id === myPersonId) return -1;
    if (b.id === myPersonId) return 1;
    return a.name.localeCompare(b.name);
  });

  function handleAddPerson() {
    const trimmed = newName.trim();
    if (!trimmed) {
      setNameError("Enter a name.");
      return;
    }
    if (trimmed.length > 40) {
      setNameError("Name must be 40 characters or fewer.");
      return;
    }
    const person: Rows["people"] = {
      id: Crypto.randomUUID(),
      trip_id: trip.id,
      name: trimmed,
      user_id: null,
      deleted_at: null,
    };
    store.batch(() => {
      store.save("people", person);
    });
    setNewName("");
    setNameError(undefined);
    setAddOpen(false);
  }

  function handleRenameSave() {
    if (!selectedPerson) return;
    const trimmed = renameText.trim();
    if (!trimmed) {
      setRenameError("Enter a name.");
      return;
    }
    if (trimmed.length > 40) {
      setRenameError("Name must be 40 characters or fewer.");
      return;
    }
    const latest =
      store.get("people", selectedPerson.id)?.data ?? selectedPerson;
    store.batch(() => {
      store.save("people", { ...latest, name: trimmed });
    });
    setRenameOpen(false);
    setSelectedPerson(null);
  }

  function handleRemovePerson(person: Rows["people"]) {
    const used = expensesUsingPerson(expenses, person.id);
    if (used.length > 0) {
      setSelectedPerson(null);
      setBlockedInfo({
        name: person.name,
        titles: used.slice(0, 5).map((e) => e.title),
      });
      return;
    }
    if (person.id === myPersonId) {
      setSelectedPerson(null);
      setLeaveTarget(person);
      return;
    }
    const latest = store.get("people", person.id)?.data ?? person;
    const deletedAt = new Date().toISOString();
    store.batch(() => {
      store.save("people", { ...latest, deleted_at: deletedAt });
    });
    setSelectedPerson(null);
    toast.show(`Removed ${latest.name}.`, {
      undo: () => {
        const current = store.get("people", person.id)?.data ?? latest;
        store.batch(() => {
          store.save("people", { ...current, deleted_at: null });
        });
      },
    });
  }

  function handleConfirmLeave() {
    if (!leaveTarget) return;
    const latest = store.get("people", leaveTarget.id)?.data ?? leaveTarget;
    const deletedAt = new Date().toISOString();
    store.batch(() => {
      store.save("people", { ...latest, deleted_at: deletedAt });
    });
    setLeaveTarget(null);
    void syncNow();
    toast.show(`Left ${trip.name}.`);
    router.replace("/");
  }

  async function handleInvite() {
    if (!hasSupabase) {
      setInviteInfo(
        "Sharing requires Supabase accounts, which are not set up in this build.",
      );
      return;
    }
    if (mode !== "user") {
      setInviteInfo(
        "Sign in with GitHub in Settings first to share this trip and invite friends.",
      );
      return;
    }
    if (!isOnline) {
      setInviteInfo("Connect to the internet to create an invite link.");
      return;
    }
    setInviteBusy(true);
    try {
      const tripEntry = store.get("trips", trip.id);
      if (!tripEntry || tripEntry.rev === 0 || tripEntry.base !== null) {
        await syncNow();
      }
      if (!store.get("trips", trip.id)?.rev) {
        setInviteInfo(
          "This trip is not saved online yet. Check Sync in Settings, then try again.",
        );
        return;
      }
      const code = await createTripInvite(trip.id);
      await Share.share({
        title: `Join ${trip.name}`,
        message: buildInviteShareMessage(trip.name, code),
      });
    } catch (err) {
      setInviteInfo(explainInviteError(err));
    } finally {
      setInviteBusy(false);
    }
  }

  const canModify = (person: Rows["people"]) => {
    const isTripOwnerPerson =
      trip.owner_id !== null
        ? person.user_id === trip.owner_id
        : person.id === myPersonId;
    if (isTripOwnerPerson) return false;
    if (isOwner) return true;
    return person.user_id === null || person.id === myPersonId;
  };

  return (
    <View style={styles.root}>
      <FlatList
        data={sortedPeople}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: tabBarSpace + spacing.base },
        ]}
        ItemSeparatorComponent={() => <View style={styles.gap} />}
        renderItem={({ item }) => {
          const isMe = item.id === myPersonId;
          const joined = Boolean(item.user_id) || isMe;
          const isTripCreator =
            trip.owner_id !== null
              ? item.user_id === trip.owner_id
              : item.id === myPersonId;

          return (
            <Card>
              <View style={styles.row}>
                <Avatar name={item.name} accent={isMe} />
                <View style={styles.info}>
                  <AppText variant="headline" numberOfLines={2}>
                    {item.name}
                  </AppText>
                  <AppText variant="caption" color={colors.muted}>
                    {isMe
                      ? isTripCreator
                        ? "You · Owner"
                        : "You"
                      : isTripCreator
                        ? "Owner"
                        : joined
                          ? "Joined"
                          : "Name only · not joined yet"}
                  </AppText>
                </View>
                <IconButton
                  icon="more-vert"
                  accessibilityLabel={`Options for ${item.name}`}
                  onPress={() => setSelectedPerson(item)}
                  color={colors.muted}
                />
              </View>
            </Card>
          );
        }}
        ListFooterComponent={
          <View style={styles.footerActions}>
            <Button
              title="Add person"
              icon="person-add"
              onPress={() => {
                setNewName("");
                setNameError(undefined);
                setAddOpen(true);
              }}
            />
            {isOwner ? (
              <Button
                title="Invite friend"
                variant="outline"
                icon="share"
                busy={inviteBusy}
                onPress={handleInvite}
              />
            ) : undefined}
            {isOwner ? (
              <Button
                title="Trip settings"
                variant="outline"
                icon="settings"
                onPress={() =>
                  router.push({
                    pathname: "/trip/[id]/edit",
                    params: { id: trip.id },
                  })
                }
              />
            ) : undefined}
          </View>
        }
      />

      <Sheet
        visible={addOpen}
        title="Add person"
        onClose={() => setAddOpen(false)}
      >
        <Field
          label="Name"
          placeholder="e.g. Mira"
          value={newName}
          onChangeText={setNewName}
          maxLength={40}
          error={nameError}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={handleAddPerson}
        />
        <AppText variant="caption" color={colors.muted}>
          Add anyone on the trip now so you can split expenses before they join.
        </AppText>
        <Button title="Add person" onPress={handleAddPerson} />
      </Sheet>

      <Sheet
        visible={Boolean(selectedPerson) && !renameOpen}
        title={selectedPerson?.name}
        onClose={() => setSelectedPerson(null)}
      >
        {selectedPerson ? (
          <View style={styles.menuList}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Rename ${selectedPerson.name}`}
              onPress={() => {
                setRenameText(selectedPerson.name);
                setRenameError(undefined);
                setRenameOpen(true);
              }}
              style={({ pressed }) => [
                styles.menuRow,
                pressed && styles.pressed,
              ]}
            >
              <Icon name="edit" size={22} color={colors.ink} />
              <AppText variant="body" style={styles.menuLabel}>
                Rename
              </AppText>
            </Pressable>

            {canModify(selectedPerson) ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  selectedPerson.id === myPersonId
                    ? "Leave trip"
                    : `Remove ${selectedPerson.name}`
                }
                onPress={() => handleRemovePerson(selectedPerson)}
                style={({ pressed }) => [
                  styles.menuRow,
                  pressed && styles.pressed,
                ]}
              >
                <Icon name="person-remove" size={22} color={colors.danger} />
                <AppText
                  variant="body"
                  color={colors.danger}
                  style={styles.menuLabel}
                >
                  {selectedPerson.id === myPersonId
                    ? "Leave trip"
                    : "Remove from trip"}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </Sheet>

      <Sheet
        visible={renameOpen}
        title="Rename person"
        onClose={() => {
          setRenameOpen(false);
          setSelectedPerson(null);
        }}
      >
        <Field
          label="Name"
          value={renameText}
          onChangeText={setRenameText}
          maxLength={40}
          error={renameError}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={handleRenameSave}
        />
        <Button title="Save name" onPress={handleRenameSave} />
      </Sheet>

      <Dialog
        visible={Boolean(blockedInfo)}
        title={`Cannot remove ${blockedInfo?.name ?? ""}`}
        message={
          blockedInfo
            ? `${blockedInfo.name} is part of: ${blockedInfo.titles.join(", ")}. Change or delete those expenses first.`
            : ""
        }
        onDismiss={() => setBlockedInfo(null)}
        actions={[
          {
            label: "OK",
            variant: "main",
            onPress: () => setBlockedInfo(null),
          },
        ]}
      />

      <Dialog
        visible={Boolean(leaveTarget)}
        title="Leave this trip?"
        message={`You will lose access to "${trip.name}" on your account.`}
        onDismiss={() => setLeaveTarget(null)}
        actions={[
          {
            label: "Leave trip",
            variant: "danger",
            onPress: handleConfirmLeave,
          },
          {
            label: "Stay",
            variant: "outline",
            onPress: () => setLeaveTarget(null),
          },
        ]}
      />

      <Dialog
        visible={Boolean(inviteInfo)}
        title="Share trip invite"
        message={inviteInfo ?? ""}
        onDismiss={() => setInviteInfo(null)}
        actions={[
          ...(mode === "guest" && hasSupabase
            ? [
                {
                  label: "Open Settings",
                  variant: "main" as const,
                  onPress: () => {
                    setInviteInfo(null);
                    router.push("/settings");
                  },
                },
              ]
            : []),
          {
            label: "OK",
            variant: mode === "guest" && hasSupabase ? "outline" : "main",
            onPress: () => setInviteInfo(null),
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.page,
  },
  list: {
    padding: spacing.base,
    paddingBottom: spacing.xl,
  },
  gap: {
    height: spacing.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  info: {
    flex: 1,
    gap: 2,
  },
  footerActions: {
    marginTop: spacing.lg,
    gap: spacing.md,
  },
  menuList: {
    gap: spacing.xs,
  },
  menuRow: {
    minHeight: touch.min,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.card,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  pressed: {
    backgroundColor: colors.boardSoft,
  },
  menuLabel: {
    fontFamily: fonts.semiBold,
  },
});
