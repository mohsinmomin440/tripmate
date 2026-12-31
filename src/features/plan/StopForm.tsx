import * as Crypto from "expo-crypto";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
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
  Chip,
  Dialog,
  Field,
  Icon,
  IconButton,
  ScreenHeader,
  TimeField,
  useToast,
  useUnsavedGuard,
} from "../../components";
import { searchBiasForTrip } from "../../core/map";
import { dayCount } from "../../core/plan";
import type { Rows } from "../../core/rows";
import {
  moveStopToDay,
  nextStopPosition,
  validateStopForm,
  type StopFormErrors,
} from "../../core/stops";
import { searchPlaces, type Place } from "../../lib/mapServices";
import { colors, fonts, radius, spacing, touch } from "../../theme";
import { useRows, useStore } from "../session";

export function StopForm({
  trip,
  stop,
  initialDay,
  initialLat = null,
  initialLng = null,
  initialName = "",
}: {
  trip: Rows["trips"];
  stop?: Rows["stops"];
  initialDay: number | null;
  initialLat?: number | null;
  initialLng?: number | null;
  initialName?: string;
}) {
  const isEdit = Boolean(stop);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const store = useStore();
  const stops = useRows("stops", trip.id);

  const maxDays = dayCount(trip.start_date, trip.end_date);
  const days = Array.from({ length: maxDays }, (_, idx) => idx + 1);

  const startDay = stop ? stop.day : initialDay;
  const startLat = stop ? stop.lat : initialLat;
  const startLng = stop ? stop.lng : initialLng;
  const startName = stop ? stop.name : initialName;

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<Place[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchDone, setSearchDone] = useState(false);
  const latestReqRef = useRef(0);
  const latestQueryRef = useRef("");

  const [name, setName] = useState(startName);
  const [note, setNote] = useState(stop?.note ?? "");
  const [day, setDay] = useState<number | null>(startDay);
  const [startTime, setStartTime] = useState<string | null>(
    stop?.start_time ?? null,
  );
  const [lat, setLat] = useState<number | null>(startLat);
  const [lng, setLng] = useState<number | null>(startLng);
  const [errors, setErrors] = useState<StopFormErrors>({});
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [doneNavigating, setDoneNavigating] = useState(false);

  const bias = searchBiasForTrip(stops);

  function handleQueryChange(nextText: string) {
    setQuery(nextText);
    const trimmed = nextText.trim();
    latestQueryRef.current = trimmed;
    latestReqRef.current += 1;
    setSearchError(null);
    setSearchDone(false);
    if (trimmed.length < 3) {
      setSearching(false);
      setResults([]);
    } else {
      setSearching(true);
    }
  }

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 3) return;

    const reqId = latestReqRef.current;

    const timer = setTimeout(() => {
      searchPlaces(trimmed, bias)
        .then((places) => {
          if (reqId !== latestReqRef.current) return;
          if (trimmed !== latestQueryRef.current) return;
          setResults(places);
          setSearchDone(true);
        })
        .catch(() => {
          if (reqId !== latestReqRef.current) return;
          setResults([]);
          setSearchError(
            "Could not search places. Check internet or enter a name below.",
          );
        })
        .finally(() => {
          if (reqId === latestReqRef.current) setSearching(false);
        });
    }, 600);

    return () => clearTimeout(timer);
    // Bias is computed from existing trip stops; only re-run when search text changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const isDirty =
    !doneNavigating &&
    (name !== startName ||
      note !== (stop?.note ?? "") ||
      day !== startDay ||
      startTime !== (stop?.start_time ?? null) ||
      lat !== startLat ||
      lng !== startLng);

  const { disablePrevention, dialog: unsavedDialog } = useUnsavedGuard(isDirty);

  function pickPlace(place: Place) {
    latestReqRef.current += 1;
    setQuery("");
    setResults([]);
    setSearchDone(false);
    setSearchError(null);
    setSearching(false);
    if (!name.trim()) {
      setName(place.name);
    } else if (!isEdit) {
      setName(place.name);
    }
    setLat(place.lat);
    setLng(place.lng);
    Keyboard.dismiss();
  }

  function handleSave() {
    const check = validateStopForm(
      { name, note, day, start_time: startTime },
      maxDays,
    );
    setErrors(check.errors);
    if (!check.ok) return;

    setDoneNavigating(true);
    disablePrevention();
    Keyboard.dismiss();
    const cleanName = name.trim();
    const cleanNote = note.trim();

    if (stop) {
      const latest = store.get("stops", stop.id)?.data ?? stop;
      const dayChanged = latest.day !== day;
      store.batch(() => {
        if (dayChanged) {
          for (const { id, ...change } of moveStopToDay(
            stops,
            latest.id,
            day,
          )) {
            const entry = store.get("stops", id);
            if (entry) {
              store.save("stops", {
                ...entry.data,
                ...change,
                ...(id === latest.id
                  ? {
                      name: cleanName,
                      note: cleanNote,
                      start_time: startTime,
                      lat,
                      lng,
                    }
                  : {}),
              });
            }
          }
        } else {
          store.save("stops", {
            ...latest,
            name: cleanName,
            note: cleanNote,
            start_time: startTime,
            lat,
            lng,
          });
        }
      });
      router.back();
      return;
    }

    const newStop: Rows["stops"] = {
      id: Crypto.randomUUID(),
      trip_id: trip.id,
      day,
      position: nextStopPosition(stops, day),
      name: cleanName,
      note: cleanNote,
      start_time: startTime,
      lat,
      lng,
      deleted_at: null,
    };
    store.batch(() => {
      store.save("stops", newStop);
    });
    router.back();
  }

  function handleDelete() {
    if (!stop) return;
    setDeleteConfirm(false);
    setDoneNavigating(true);
    disablePrevention();
    Keyboard.dismiss();
    const latest = store.get("stops", stop.id)?.data ?? stop;
    const deletedAt = new Date().toISOString();
    store.batch(() => {
      store.save("stops", { ...latest, deleted_at: deletedAt });
    });
    router.back();
    toast.show(`Removed "${latest.name}".`, {
      undo: () => {
        const current = store.get("stops", stop.id)?.data ?? latest;
        store.batch(() => {
          store.save("stops", { ...current, deleted_at: null });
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
        title={isEdit ? "Edit stop" : "Add stop"}
        onBack={() => router.back()}
      />

      <ScrollView
        contentContainerStyle={styles.form}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.searchSection}>
          <Field
            label="Search a place"
            placeholder="Type at least 3 letters (optional)"
            value={query}
            onChangeText={handleQueryChange}
            autoCapitalize="words"
            returnKeyType="search"
          />

          {searching ? (
            <View style={styles.statusRow}>
              <ActivityIndicator size="small" color={colors.board} />
              <AppText variant="caption" color={colors.muted}>
                Searching places…
              </AppText>
            </View>
          ) : null}

          {searchError ? (
            <AppText variant="caption" color={colors.danger}>
              {searchError}
            </AppText>
          ) : null}

          {!searching && searchDone && results.length === 0 ? (
            <AppText variant="caption" color={colors.muted}>
              No places found. Enter a name below to add without a map pin.
            </AppText>
          ) : null}

          {results.length > 0 ? (
            <View style={styles.resultsCard}>
              {results.map((place, index) => (
                <Pressable
                  key={place.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${place.name}${place.area ? `, ${place.area}` : ""}`}
                  onPress={() => pickPlace(place)}
                  style={({ pressed }) => [
                    styles.resultRow,
                    index > 0 && styles.resultBorder,
                    pressed && styles.resultPressed,
                  ]}
                >
                  <Icon name="place" size={20} color={colors.board} />
                  <View style={styles.resultText}>
                    <AppText variant="headline" numberOfLines={1}>
                      {place.name}
                    </AppText>
                    {place.area ? (
                      <AppText
                        variant="caption"
                        color={colors.muted}
                        numberOfLines={1}
                      >
                        {place.area}
                      </AppText>
                    ) : null}
                  </View>
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={styles.pinBadgeRow}>
            <Icon
              name={lat !== null && lng !== null ? "place" : "edit"}
              size={16}
              color={lat !== null && lng !== null ? colors.board : colors.muted}
            />
            <AppText
              variant="caption"
              color={lat !== null && lng !== null ? colors.board : colors.muted}
              style={styles.pinStatusText}
            >
              {lat !== null && lng !== null
                ? `Map pin set (${lat.toFixed(4)}, ${lng.toFixed(4)})`
                : "No map pin — name only"}
            </AppText>
            {lat !== null && lng !== null ? (
              <IconButton
                icon="close"
                size={18}
                accessibilityLabel="Remove map pin"
                onPress={() => {
                  setLat(null);
                  setLng(null);
                }}
                color={colors.muted}
              />
            ) : null}
          </View>
        </View>

        <Field
          label="Place or stop name"
          placeholder="e.g. Fort Aguada"
          value={name}
          onChangeText={setName}
          maxLength={120}
          error={errors.name}
        />

        <View style={styles.section}>
          <AppText variant="subhead" style={styles.label}>
            Day
          </AppText>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.dayChips}
          >
            {days.map((d) => (
              <Chip
                key={d}
                label={`Day ${d}`}
                selected={day === d}
                onPress={() => setDay(d)}
              />
            ))}
            <Chip
              label="Ideas"
              icon="lightbulb-outline"
              selected={day === null}
              onPress={() => setDay(null)}
            />
          </ScrollView>
          {errors.day ? (
            <AppText variant="caption" color={colors.danger}>
              {errors.day}
            </AppText>
          ) : null}
        </View>

        <TimeField
          label="Time"
          value={startTime}
          onChange={setStartTime}
          hint="Optional. Keeps your stop order unchanged."
          error={errors.start_time}
        />

        <Field
          label="Note"
          placeholder="Optional details, timings, or tickets"
          value={note}
          onChangeText={setNote}
          maxLength={1000}
          multiline
          error={errors.note}
        />

        {isEdit ? (
          <View style={styles.deleteWrap}>
            <Button
              title="Delete stop"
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
          title={isEdit ? "Save stop" : "Add stop"}
          onPress={handleSave}
        />
      </View>

      <Dialog
        visible={deleteConfirm}
        title="Delete stop?"
        message="You can undo this for a few seconds after deleting."
        onDismiss={() => setDeleteConfirm(false)}
        actions={[
          {
            label: "Delete stop",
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
  searchSection: {
    gap: spacing.sm,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  resultsCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    overflow: "hidden",
  },
  resultRow: {
    minHeight: touch.min,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  resultBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  resultPressed: {
    backgroundColor: colors.boardSoft,
  },
  resultText: {
    flex: 1,
    gap: 2,
  },
  pinBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    minHeight: 32,
  },
  pinStatusText: {
    flex: 1,
    fontFamily: fonts.semiBold,
  },
  section: {
    gap: spacing.xs,
  },
  label: {
    fontFamily: fonts.semiBold,
    color: colors.ink,
  },
  dayChips: {
    gap: spacing.sm,
    paddingVertical: spacing.xs,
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
