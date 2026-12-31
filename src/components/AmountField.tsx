import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { colors, fonts, radius, sizes, spacing, touch } from "../theme";
import { AppText } from "./AppText";

export function AmountField({
  label,
  currency,
  value,
  onChangeText,
  placeholder = "0",
  hint,
  error,
  autoFocus = false,
}: {
  label: string;
  currency: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  hint?: string;
  error?: string;
  autoFocus?: boolean;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.wrapper}>
      <AppText variant="subhead" style={styles.label}>
        {label}
      </AppText>
      <View
        style={[
          styles.row,
          focused && styles.focused,
          error ? styles.errored : undefined,
        ]}
      >
        <AppText variant="title" color={colors.muted} style={styles.currency}>
          {currency}
        </AppText>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          keyboardType="decimal-pad"
          autoFocus={autoFocus}
          accessibilityLabel={`${label} in ${currency}`}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={styles.input}
        />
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
    minHeight: 64,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    paddingHorizontal: spacing.base,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  focused: {
    borderColor: colors.board,
    borderWidth: 1.5,
  },
  errored: {
    borderColor: colors.danger,
  },
  currency: {
    fontFamily: fonts.semiBold,
  },
  input: {
    flex: 1,
    minHeight: touch.min,
    fontFamily: fonts.bold,
    fontSize: sizes.xl,
    color: colors.ink,
    paddingVertical: spacing.sm,
  },
});
