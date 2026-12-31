import DateTimePicker, {
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { colors, fonts, radius, spacing, touch } from "../theme";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { IconButton } from "./IconButton";
import { Sheet } from "./Sheet";

function timeToDate(hhmm: string | null): Date {
  if (hhmm && /^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) {
    const [h, m] = hhmm.split(":").map(Number);
    return new Date(2027, 0, 1, h, m, 0);
  }
  return new Date(2027, 0, 1, 9, 0, 0);
}

function dateToTime(date: Date): string {
  const h = String(date.getHours()).padStart(2, "0");
  const m = String(date.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

export function TimeField({
  label,
  value,
  onChange,
  hint,
  error,
}: {
  label: string;
  value: string | null;
  onChange: (hhmm: string | null) => void;
  hint?: string;
  error?: string;
}) {
  const [openFallback, setOpenFallback] = useState(false);

  function openPicker() {
    const current = timeToDate(value);
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: current,
        mode: "time",
        is24Hour: true,
        onChange: (event, selected) => {
          if (event.type === "set" && selected) {
            onChange(dateToTime(selected));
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
      <View style={[styles.row, error ? styles.errored : undefined]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${value ?? "Not set"}`}
          onPress={openPicker}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        >
          <Icon name="schedule" size={20} color={colors.board} />
          <AppText
            variant="body"
            color={value ? colors.ink : colors.muted}
            style={styles.value}
          >
            {value ?? "Optional"}
          </AppText>
        </Pressable>
        {value ? (
          <IconButton
            icon="close"
            accessibilityLabel={`Clear ${label}`}
            onPress={() => onChange(null)}
            color={colors.muted}
          />
        ) : null}
      </View>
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
            value={timeToDate(value)}
            mode="time"
            display="spinner"
            onChange={(_event, selected) => {
              if (selected) onChange(dateToTime(selected));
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
  row: {
    minHeight: touch.min,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
  },
  button: {
    flex: 1,
    minHeight: touch.min,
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
