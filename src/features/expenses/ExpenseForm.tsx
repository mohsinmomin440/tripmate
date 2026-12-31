import * as Crypto from "expo-crypto";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AmountField,
  AppText,
  Avatar,
  Button,
  Chip,
  DateField,
  Dialog,
  Field,
  Icon,
  IconButton,
  ScreenHeader,
  useToast,
  useUnsavedGuard,
} from "../../components";
import {
  computeEqualSplit,
  computeExactSplit,
  computeSharesSplit,
  formatMinor,
  minorToInput,
  parsePositiveAmountInput,
  validateExpenseForm,
  type SplitMode,
} from "../../core/expenses";
import { currencyDigits } from "../../core/money";
import type { Rows } from "../../core/rows";
import { localTodayIso } from "../../core/trips";
import { colors, fonts, radius, sizes, spacing, touch } from "../../theme";
import { useRows, useSession, useStore } from "../session";

function detectInitialSplitMode(
  expense: Rows["expenses"] | undefined,
  people: Rows["people"][],
  digits: number,
): {
  mode: SplitMode;
  equalIds: string[];
  shares: Record<string, number>;
  exact: Record<string, string>;
} {
  const allIds = people.map((p) => p.id);
  const defaultShares: Record<string, number> = {};
  const defaultExact: Record<string, string> = {};
  for (const id of allIds) {
    defaultShares[id] = 1;
    defaultExact[id] = "";
  }

  if (!expense) {
    return {
      mode: "equal",
      equalIds: allIds,
      shares: defaultShares,
      exact: defaultExact,
    };
  }

  const splitIds = Object.keys(expense.split).filter(
    (id) => (expense.split[id] ?? 0) > 0,
  );
  const equalCandidate = computeEqualSplit(expense.amount, splitIds);
  const matchesEqual =
    splitIds.length > 0 &&
    splitIds.every((id) => equalCandidate[id] === expense.split[id]);

  for (const id of allIds) {
    const val = expense.split[id] ?? 0;
    defaultExact[id] = val > 0 ? minorToInput(val, digits) : "";
    defaultShares[id] = val > 0 ? 1 : 0;
  }

  if (matchesEqual) {
    return {
      mode: "equal",
      equalIds: splitIds,
      shares: defaultShares,
      exact: defaultExact,
    };
  }

  return {
    mode: "exact",
    equalIds: splitIds.length > 0 ? splitIds : allIds,
    shares: defaultShares,
    exact: defaultExact,
  };
}

export function ExpenseForm({
  trip,
  expense,
}: {
  trip: Rows["trips"];
  expense?: Rows["expenses"];
}) {
  const isEdit = Boolean(expense);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const store = useStore();
  const { mode, userId } = useSession();
  const people = useRows("people", trip.id);

  const digits = currencyDigits(trip.currency);
  const myPersonId =
    mode === "user"
      ? (people.find((p) => p.user_id === userId)?.id ?? people[0]?.id ?? "")
      : (store.getMeta(`me:${trip.id}`) ?? people[0]?.id ?? "");

  const initialSplit = detectInitialSplitMode(expense, people, digits);
  const initialAmount = expense ? minorToInput(expense.amount, digits) : "";
  const initialTitle = expense?.title ?? "";
  const initialDate = expense?.spent_on ?? localTodayIso();
  const initialPaidBy = expense?.paid_by ?? myPersonId;

  const [amountText, setAmountText] = useState(initialAmount);
  const [title, setTitle] = useState(initialTitle);
  const [spentOn, setSpentOn] = useState(initialDate);
  const [paidBy, setPaidBy] = useState(initialPaidBy);
  const [splitMode, setSplitMode] = useState<SplitMode>(initialSplit.mode);
  const [equalSelectedIds, setEqualSelectedIds] = useState<string[]>(
    initialSplit.equalIds,
  );
  const [sharesById, setSharesById] = useState<Record<string, number>>(
    initialSplit.shares,
  );
  const [exactTextById, setExactTextById] = useState<Record<string, string>>(
    initialSplit.exact,
  );
  const [submitted, setSubmitted] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [doneNavigating, setDoneNavigating] = useState(false);

  const parsedAmount = parsePositiveAmountInput(amountText, digits) ?? 0;

  const liveEqual = computeEqualSplit(parsedAmount, equalSelectedIds);
  const liveShares = computeSharesSplit(parsedAmount, sharesById);
  const liveExact = computeExactSplit(parsedAmount, exactTextById, digits);

  const liveSplit =
    splitMode === "equal"
      ? liveEqual
      : splitMode === "shares"
        ? liveShares
        : liveExact.split;

  const validation = validateExpenseForm(
    {
      title,
      amountText,
      spentOn,
      paidBy,
      splitMode,
      equalSelectedIds,
      sharesById,
      exactTextById,
    },
    trip.currency,
  );

  const exactBlocked =
    splitMode === "exact" &&
    (validation.amountMinor === null || liveExact.leftMinor !== 0);

  const isDirty =
    !doneNavigating &&
    (amountText !== initialAmount ||
      title !== initialTitle ||
      spentOn !== initialDate ||
      paidBy !== initialPaidBy ||
      splitMode !== initialSplit.mode ||
      JSON.stringify(equalSelectedIds) !==
        JSON.stringify(initialSplit.equalIds) ||
      JSON.stringify(sharesById) !== JSON.stringify(initialSplit.shares) ||
      JSON.stringify(exactTextById) !== JSON.stringify(initialSplit.exact));

  const { disablePrevention, dialog: unsavedDialog } = useUnsavedGuard(isDirty);

  function toggleEqualPerson(id: string) {
    setEqualSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function changeShares(id: string, delta: number) {
    setSharesById((prev) => {
      const next = Math.max(0, (prev[id] ?? 0) + delta);
      return { ...prev, [id]: next };
    });
  }

  function handleSave() {
    setSubmitted(true);
    if (!validation.ok || validation.amountMinor === null) return;

    setDoneNavigating(true);
    disablePrevention();
    Keyboard.dismiss();

    const cleanTitle = title.trim();
    if (expense) {
      const latest = store.get("expenses", expense.id)?.data ?? expense;
      store.batch(() => {
        store.save("expenses", {
          ...latest,
          title: cleanTitle,
          amount: validation.amountMinor as number,
          paid_by: paidBy,
          split: validation.split,
          spent_on: spentOn,
        });
      });
    } else {
      store.batch(() => {
        store.save("expenses", {
          id: Crypto.randomUUID(),
          trip_id: trip.id,
          kind: "expense",
          title: cleanTitle,
          amount: validation.amountMinor as number,
          paid_by: paidBy,
          split: validation.split,
          spent_on: spentOn,
          deleted_at: null,
        });
      });
    }
    router.back();
  }

  function handleDelete() {
    if (!expense) return;
    setDeleteConfirm(false);
    setDoneNavigating(true);
    disablePrevention();
    Keyboard.dismiss();
    const latest = store.get("expenses", expense.id)?.data ?? expense;
    const deletedAt = new Date().toISOString();
    store.batch(() => {
      store.save("expenses", { ...latest, deleted_at: deletedAt });
    });
    router.back();
    toast.show(`Removed "${latest.title}".`, {
      undo: () => {
        const current = store.get("expenses", expense.id)?.data ?? latest;
        store.batch(() => {
          store.save("expenses", { ...current, deleted_at: null });
        });
      },
    });
  }

  const exactRemainText =
    liveExact.leftMinor === 0
      ? `${formatMinor(0, trip.currency)} left`
      : liveExact.leftMinor > 0
        ? `${formatMinor(liveExact.leftMinor, trip.currency)} left`
        : `${formatMinor(-liveExact.leftMinor, trip.currency)} over`;

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScreenHeader
        title={isEdit ? "Edit expense" : "Add expense"}
        onBack={() => router.back()}
      />

      <ScrollView
        contentContainerStyle={styles.form}
        keyboardShouldPersistTaps="handled"
      >
        <AmountField
          label="Amount"
          currency={trip.currency}
          value={amountText}
          onChangeText={setAmountText}
          autoFocus={!isEdit}
          error={submitted ? validation.errors.amount : undefined}
        />

        <Field
          label="Title"
          placeholder="e.g. Dinner at beach shack"
          value={title}
          onChangeText={setTitle}
          maxLength={80}
          error={submitted ? validation.errors.title : undefined}
        />

        <DateField
          label="Date"
          value={spentOn}
          onChange={setSpentOn}
          error={submitted ? validation.errors.spentOn : undefined}
        />

        <View style={styles.section}>
          <AppText variant="subhead" style={styles.label}>
            Paid by
          </AppText>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
          >
            {people.map((person) => (
              <Chip
                key={person.id}
                label={person.name}
                selected={paidBy === person.id}
                onPress={() => setPaidBy(person.id)}
              />
            ))}
          </ScrollView>
          {submitted && validation.errors.paidBy ? (
            <AppText variant="caption" color={colors.danger}>
              {validation.errors.paidBy}
            </AppText>
          ) : null}
        </View>

        <View style={styles.section}>
          <View style={styles.splitHeader}>
            <AppText variant="subhead" style={styles.label}>
              Split
            </AppText>
            {splitMode === "exact" ? (
              <AppText
                variant="caption"
                color={liveExact.leftMinor === 0 ? colors.good : colors.danger}
                style={styles.remainText}
              >
                {exactRemainText}
              </AppText>
            ) : null}
          </View>

          <View style={styles.modeRow}>
            {(
              [
                { id: "equal", label: "Equal" },
                { id: "shares", label: "Shares" },
                { id: "exact", label: "Exact" },
              ] as const
            ).map((item) => (
              <Chip
                key={item.id}
                label={item.label}
                selected={splitMode === item.id}
                onPress={() => setSplitMode(item.id)}
                style={styles.modeChip}
              />
            ))}
          </View>

          <View style={styles.splitCard}>
            {people.map((person, index) => {
              const liveAmt = liveSplit[person.id] ?? 0;
              const isSelected = equalSelectedIds.includes(person.id);
              const shareCount = sharesById[person.id] ?? 0;
              const exactVal = exactTextById[person.id] ?? "";

              if (splitMode === "equal") {
                return (
                  <Pressable
                    key={person.id}
                    accessibilityRole="checkbox"
                    accessibilityLabel={`${person.name}, ${formatMinor(liveAmt, trip.currency)}`}
                    accessibilityState={{ checked: isSelected }}
                    onPress={() => toggleEqualPerson(person.id)}
                    style={({ pressed }) => [
                      styles.splitRow,
                      index > 0 && styles.splitBorder,
                      pressed && styles.rowPressed,
                    ]}
                  >
                    <Icon
                      name={
                        isSelected ? "check-box" : "check-box-outline-blank"
                      }
                      size={24}
                      color={isSelected ? colors.board : colors.muted}
                    />
                    <Avatar name={person.name} size={34} />
                    <AppText
                      variant="body"
                      style={styles.personName}
                      numberOfLines={1}
                    >
                      {person.name}
                    </AppText>
                    <AppText
                      variant="headline"
                      color={isSelected ? colors.ink : colors.muted}
                    >
                      {formatMinor(liveAmt, trip.currency)}
                    </AppText>
                  </Pressable>
                );
              }

              if (splitMode === "shares") {
                return (
                  <View
                    key={person.id}
                    style={[styles.splitRow, index > 0 && styles.splitBorder]}
                  >
                    <Avatar name={person.name} size={34} />
                    <View style={styles.personCol}>
                      <AppText variant="body" numberOfLines={1}>
                        {person.name}
                      </AppText>
                      <AppText variant="caption" color={colors.muted}>
                        {formatMinor(liveAmt, trip.currency)}
                      </AppText>
                    </View>
                    <View style={styles.stepper}>
                      <IconButton
                        icon="remove-circle-outline"
                        accessibilityLabel={`Decrease shares for ${person.name}`}
                        disabled={shareCount <= 0}
                        onPress={() => changeShares(person.id, -1)}
                        color={colors.board}
                      />
                      <AppText variant="headline" style={styles.shareNum}>
                        {shareCount}
                      </AppText>
                      <IconButton
                        icon="add-circle-outline"
                        accessibilityLabel={`Increase shares for ${person.name}`}
                        onPress={() => changeShares(person.id, 1)}
                        color={colors.board}
                      />
                    </View>
                  </View>
                );
              }

              return (
                <View
                  key={person.id}
                  style={[styles.splitRow, index > 0 && styles.splitBorder]}
                >
                  <Avatar name={person.name} size={34} />
                  <AppText
                    variant="body"
                    style={styles.personName}
                    numberOfLines={1}
                  >
                    {person.name}
                  </AppText>
                  <TextInput
                    value={exactVal}
                    onChangeText={(next) =>
                      setExactTextById((prev) => ({
                        ...prev,
                        [person.id]: next,
                      }))
                    }
                    placeholder="0"
                    placeholderTextColor={colors.muted}
                    keyboardType="decimal-pad"
                    accessibilityLabel={`Exact amount for ${person.name}`}
                    style={styles.exactInput}
                  />
                </View>
              );
            })}
          </View>

          {submitted && validation.errors.split ? (
            <AppText variant="caption" color={colors.danger}>
              {validation.errors.split}
            </AppText>
          ) : null}
        </View>

        {isEdit ? (
          <View style={styles.deleteWrap}>
            <Button
              title="Delete expense"
              variant="dangerQuiet"
              icon="delete"
              onPress={() => setDeleteConfirm(true)}
            />
          </View>
        ) : null}
      </ScrollView>

      <View
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom, spacing.base) },
        ]}
      >
        <Button
          title={isEdit ? "Save expense" : "Add expense"}
          disabled={exactBlocked}
          onPress={handleSave}
        />
      </View>

      <Dialog
        visible={deleteConfirm}
        title="Delete expense?"
        message="You can undo this for a few seconds after deleting."
        onDismiss={() => setDeleteConfirm(false)}
        actions={[
          {
            label: "Delete expense",
            variant: "danger",
            onPress: handleDelete,
          },
          {
            label: "Cancel",
            variant: "outline",
            onPress: () => setDeleteConfirm(false),
          },
        ]}
      />

      {unsavedDialog}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.page,
  },
  form: {
    padding: spacing.base,
    gap: spacing.base,
    paddingBottom: spacing.xl,
  },
  section: {
    gap: spacing.xs,
  },
  label: {
    fontFamily: fonts.semiBold,
    color: colors.ink,
  },
  chipsRow: {
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  splitHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  remainText: {
    fontFamily: fonts.bold,
  },
  modeRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  modeChip: {
    flex: 1,
    alignItems: "center",
  },
  splitCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    overflow: "hidden",
  },
  splitRow: {
    minHeight: touch.min + 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  splitBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  rowPressed: {
    backgroundColor: colors.boardSoft,
  },
  personName: {
    flex: 1,
  },
  personCol: {
    flex: 1,
    gap: 2,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
  },
  shareNum: {
    minWidth: 28,
    textAlign: "center",
  },
  exactInput: {
    minWidth: 100,
    minHeight: touch.min,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    paddingHorizontal: spacing.md,
    fontFamily: fonts.semiBold,
    fontSize: sizes.md,
    color: colors.ink,
    textAlign: "right",
    backgroundColor: colors.page,
  },
  deleteWrap: {
    marginTop: spacing.md,
  },
  footer: {
    backgroundColor: colors.page,
    paddingHorizontal: spacing.base,
    paddingTop: spacing.md,
  },
});
