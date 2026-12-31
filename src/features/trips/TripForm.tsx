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
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AppText,
  Button,
  DateField,
  Dialog,
  Field,
  Icon,
  ScreenHeader,
  Sheet,
  useToast,
  useUnsavedGuard,
} from "../../components";
import { dayCount } from "../../core/plan";
import type { Rows } from "../../core/rows";
import {
  COMMON_CURRENCIES,
  localTodayIso,
  stopsMovedToIdeasOnShorten,
  validateTripForm,
  type TripFormErrors,
} from "../../core/trips";
import { colors, fonts, radius, spacing, touch } from "../../theme";
import { useRows, useSession, useStore } from "../session";

function defaultEndDate(startIso: string): string {
  const [y, m, d] = startIso.split("-").map(Number);
  const ms = Date.UTC(y, m - 1, d) + 2 * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

export function TripForm({ trip }: { trip?: Rows["trips"] }) {
  const isEdit = Boolean(trip);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const store = useStore();
  const { mode, userId, userName } = useSession();

  const tripId = trip?.id ?? "";
  const stops = useRows("stops", tripId || undefined);
  const expenses = useRows("expenses", tripId || undefined);
  const hasExpenses = isEdit && expenses.length > 0;

  const today = localTodayIso();
  const initialStart = trip?.start_date ?? today;
  const initialEnd = trip?.end_date ?? defaultEndDate(today);
  const initialCurrency = trip?.currency ?? "INR";
  const initialMe = userName ?? store.getMeta("last_me_name") ?? "";

  const [name, setName] = useState(trip?.name ?? "");
  const [destination, setDestination] = useState(trip?.destination ?? "");
  const [startDate, setStartDate] = useState(initialStart);
  const [endDate, setEndDate] = useState(initialEnd);
  const [currency, setCurrency] = useState(initialCurrency);
  const [customCurrency, setCustomCurrency] = useState("");
  const [meName, setMeName] = useState(initialMe);
  const [errors, setErrors] = useState<TripFormErrors>({});
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [shortenDialogCount, setShortenDialogCount] = useState<number | null>(
    null,
  );
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [doneNavigating, setDoneNavigating] = useState(false);

  const isDirty =
    !doneNavigating &&
    (name !== (trip?.name ?? "") ||
      destination !== (trip?.destination ?? "") ||
      startDate !== initialStart ||
      endDate !== initialEnd ||
      currency !== initialCurrency ||
      (!isEdit && meName !== initialMe));

  const { disablePrevention, dialog: unsavedDialog } = useUnsavedGuard(isDirty);

  function commitSave() {
    const cleanName = name.trim();
    const cleanDest = destination.trim();
    const cleanMe = meName.trim();

    setDoneNavigating(true);
    disablePrevention();
    Keyboard.dismiss();

    if (trip) {
      const latest = store.get("trips", trip.id)?.data ?? trip;
      const newDays = dayCount(startDate, endDate);
      const movedStops = stopsMovedToIdeasOnShorten(stops, newDays);
      store.batch(() => {
        store.save("trips", {
          ...latest,
          name: cleanName,
          destination: cleanDest,
          start_date: startDate,
          end_date: endDate,
          currency,
        });
        for (const s of movedStops) {
          const currentStop = store.get("stops", s.id)?.data ?? s;
          store.save("stops", { ...currentStop, day: null });
        }
      });
      if (movedStops.length > 0) {
        toast.show(
          `Moved ${movedStops.length} ${movedStops.length === 1 ? "stop" : "stops"} to Ideas.`,
        );
      }
      router.back();
      return;
    }

    const newTripId = Crypto.randomUUID();
    const personId = Crypto.randomUUID();
    const ownerId = mode === "user" && userId ? userId : null;

    store.batch(() => {
      store.save("trips", {
        id: newTripId,
        owner_id: ownerId,
        name: cleanName,
        destination: cleanDest,
        start_date: startDate,
        end_date: endDate,
        currency,
        deleted_at: null,
      });
      store.save("people", {
        id: personId,
        trip_id: newTripId,
        name: cleanMe,
        user_id: ownerId,
        deleted_at: null,
      });
      if (!ownerId) {
        store.setMeta(`me:${newTripId}`, personId);
      }
      store.setMeta("last_me_name", cleanMe);
    });
    router.replace({ pathname: "/trip/[id]", params: { id: newTripId } });
  }

  function handleSave() {
    const check = validateTripForm(
      {
        name,
        destination,
        start_date: startDate,
        end_date: endDate,
        currency,
        meName,
      },
      {
        requireMeName: !isEdit,
        hasExpenses,
        originalCurrency: trip?.currency,
      },
    );
    setErrors(check.errors);
    if (!check.ok) return;

    if (trip) {
      const moved = stopsMovedToIdeasOnShorten(
        stops,
        dayCount(startDate, endDate),
      );
      if (moved.length > 0) {
        setShortenDialogCount(moved.length);
        return;
      }
    }
    commitSave();
  }

  function handleDelete() {
    if (!trip) return;
    setDeleteConfirmOpen(false);
    setDoneNavigating(true);
    disablePrevention();
    Keyboard.dismiss();
    const latest = store.get("trips", trip.id)?.data ?? trip;
    const deletedAt = new Date().toISOString();
    store.batch(() => {
      store.save("trips", { ...latest, deleted_at: deletedAt });
    });
    router.replace("/");
    toast.show(`Deleted "${latest.name}".`, {
      undo: () => {
        const current = store.get("trips", trip.id)?.data ?? latest;
        store.batch(() => {
          store.save("trips", { ...current, deleted_at: null });
        });
      },
    });
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScreenHeader
        title={isEdit ? "Edit trip" : "New trip"}
        onBack={() => router.back()}
      />

      <ScrollView
        contentContainerStyle={styles.form}
        keyboardShouldPersistTaps="handled"
      >
        <Field
          label="Trip name"
          placeholder="e.g. Goa with college friends"
          value={name}
          onChangeText={setName}
          maxLength={80}
          error={errors.name}
          autoFocus={!isEdit}
        />

        <Field
          label="Destination"
          placeholder="Optional, e.g. North Goa"
          value={destination}
          onChangeText={setDestination}
          maxLength={120}
          error={errors.destination}
        />

        <DateField
          label="Start date"
          value={startDate}
          onChange={(nextStart) => {
            setStartDate(nextStart);
            if (endDate < nextStart) {
              setEndDate(nextStart);
            }
          }}
          error={errors.start_date}
        />

        <DateField
          label="End date"
          value={endDate}
          onChange={setEndDate}
          error={errors.end_date}
        />

        <View style={styles.currencyWrap}>
          <AppText variant="subhead" style={styles.label}>
            Currency
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Currency: ${currency}`}
            accessibilityState={{ disabled: hasExpenses }}
            disabled={hasExpenses}
            onPress={() => setCurrencyOpen(true)}
            style={({ pressed }) => [
              styles.pickerRow,
              pressed && !hasExpenses && styles.pickerPressed,
              hasExpenses && styles.pickerDisabled,
            ]}
          >
            <AppText variant="headline">{currency}</AppText>
            <Icon
              name={hasExpenses ? "lock" : "chevron-right"}
              size={20}
              color={colors.muted}
            />
          </Pressable>
          {errors.currency ? (
            <AppText variant="caption" color={colors.danger}>
              {errors.currency}
            </AppText>
          ) : hasExpenses ? (
            <AppText variant="caption" color={colors.muted}>
              Currency cannot be changed once an expense is added.
            </AppText>
          ) : null}
        </View>

        {!isEdit ? (
          <Field
            label="Your name"
            placeholder="Shown on expenses"
            value={meName}
            onChangeText={setMeName}
            maxLength={40}
            error={errors.meName}
          />
        ) : null}

        {isEdit ? (
          <View style={styles.deleteSection}>
            <Button
              title="Delete trip"
              variant="dangerQuiet"
              icon="delete"
              onPress={() => setDeleteConfirmOpen(true)}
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
          title={isEdit ? "Save changes" : "Create trip"}
          onPress={handleSave}
        />
      </View>

      <Sheet
        visible={currencyOpen}
        title="Trip currency"
        onClose={() => setCurrencyOpen(false)}
      >
        {COMMON_CURRENCIES.map((item) => (
          <Pressable
            key={item.code}
            accessibilityRole="button"
            accessibilityState={{ selected: currency === item.code }}
            onPress={() => {
              setCurrency(item.code);
              setCurrencyOpen(false);
            }}
            style={({ pressed }) => [
              styles.currencyItem,
              currency === item.code && styles.currencySelected,
              pressed && styles.pickerPressed,
            ]}
          >
            <AppText variant="body">{item.label}</AppText>
            {currency === item.code ? (
              <Icon name="check" size={20} color={colors.board} />
            ) : null}
          </Pressable>
        ))}

        <Field
          label="Other 3-letter code"
          placeholder="e.g. CAD"
          value={customCurrency}
          onChangeText={(text) => setCustomCurrency(text.toUpperCase())}
          maxLength={3}
          autoCapitalize="characters"
        />
        <Button
          title="Use code"
          variant="outline"
          disabled={!/^[A-Z]{3}$/.test(customCurrency.trim())}
          onPress={() => {
            setCurrency(customCurrency.trim().toUpperCase());
            setCustomCurrency("");
            setCurrencyOpen(false);
          }}
        />
      </Sheet>

      <Dialog
        visible={shortenDialogCount !== null}
        title="Shorten trip?"
        message={`Shortening this trip will move ${shortenDialogCount ?? 0} ${shortenDialogCount === 1 ? "stop" : "stops"} to Ideas.`}
        onDismiss={() => setShortenDialogCount(null)}
        actions={[
          {
            label: "Move to Ideas & save",
            variant: "main",
            onPress: () => {
              setShortenDialogCount(null);
              commitSave();
            },
          },
          {
            label: "Cancel",
            variant: "outline",
            onPress: () => setShortenDialogCount(null),
          },
        ]}
      />

      <Dialog
        visible={deleteConfirmOpen}
        title="Delete trip?"
        message="You can undo this for a few seconds after deleting."
        onDismiss={() => setDeleteConfirmOpen(false)}
        actions={[
          {
            label: "Delete trip",
            variant: "danger",
            onPress: handleDelete,
          },
          {
            label: "Cancel",
            variant: "outline",
            onPress: () => setDeleteConfirmOpen(false),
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
  currencyWrap: {
    gap: spacing.xs,
  },
  label: {
    fontFamily: fonts.semiBold,
    color: colors.ink,
  },
  pickerRow: {
    minHeight: touch.min,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    paddingHorizontal: spacing.base,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  pickerPressed: {
    backgroundColor: colors.boardSoft,
  },
  pickerDisabled: {
    backgroundColor: colors.page,
  },
  deleteSection: {
    marginTop: spacing.lg,
  },
  footer: {
    backgroundColor: colors.page,
    paddingHorizontal: spacing.base,
    paddingTop: spacing.md,
  },
  currencyItem: {
    minHeight: touch.min,
    paddingHorizontal: spacing.base,
    borderRadius: radius.card,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  currencySelected: {
    backgroundColor: colors.boardSoft,
  },
});
