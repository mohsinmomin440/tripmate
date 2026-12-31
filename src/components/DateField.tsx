import DateTimePicker, {
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { formatFullDate, isIsoDate } from "../core/trips";
import { colors, fonts, radius, spacing, touch } from "../theme";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";

function isoToLocalDate(iso: string): Date {
  if (!isIsoDate(iso)) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
  }
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

function localDateToIso(date: Date): string {
  const y = String(date.getFullYear()).padStart(4, "0");
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function DateField({
  label,
  value,
  onChange,
  minimumDate,
  maximumDate,
  hint,
  error,
}: {
  label: string;
  value: string;
  onChange: (isoDate: string) => void;
  minimumDate?: string;
  maximumDate?: string;
  hint?: string;
  error?: string;
}) {
  const [openFallback, setOpenFallback] = useState(false);

  const current = isoToLocalDate(value);
  const min =
    minimumDate && isIsoDate(minimumDate)
      ? isoToLocalDate(minimumDate)
      : undefined;
  const max =
    maximumDate && isIsoDate(maximumDate)
      ? isoToLocalDate(maximumDate)
      : undefined;

  function openPicker() {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: current,
        mode: "date",
        minimumDate: min,
        maximumDate: max,
        onChange: (event, selected) => {
          if (event.type === "set" && selected) {
            onChange(localDateToIso(selected));
          }
        },
      });
      return;
    }
    setOpenFallback(true);
  }

  return (
    <View style={styles.wrapper}>
      <AppText variant="subhead" style={styles.label}>
        {label}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${isIsoDate(value) ? formatFullDate(value) : "Not set"}`}
        onPress={openPicker}
        style={({ pressed }) => [
          styles.button,
          pressed && styles.pressed,
          error ? styles.errored : undefined,
        ]}
      >
        <Icon name="calendar-today" size={20} color={colors.board} />
        <AppText variant="body" style={styles.value}>
          {isIsoDate(value) ? formatFullDate(value) : "Select date"}
        </AppText>
      </Pressable>
      {error ? (
        <AppText
          variant="caption"
          color={colors.danger}
          accessibilityLiveRegion="polite"
        >
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" color={colors.muted}>
          {hint}
        </AppText>
      ) : null}

      {Platform.OS !== "android" && openFallback ? (
        <Sheet
          visible={openFallback}
          title={label}
          onClose={() => setOpenFallback(false)}
        >
          <DateTimePicker
            value={current}
            mode="date"
            display="spinner"
            minimumDate={min}
            maximumDate={max}
            onChange={(_event, selected) => {
              if (selected) onChange(localDateToIso(selected));
            }}
          />
          <Button title="Done" onPress={() => setOpenFallback(false)} />
        </Sheet>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.xs,
  },
  label: {
    fontFamily: fonts.semiBold,
    color: colors.ink,
  },
  button: {
    minHeight: touch.min,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  pressed: {
    backgroundColor: colors.boardSoft,
  },
  errored: {
    borderColor: colors.danger,
  },
  value: {
    flex: 1,
  },
});
