import { useState } from "react";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { colors, fonts, radius, sizes, spacing, touch } from "../theme";
import { AppText } from "./AppText";

export function Field({
  label,
  hint,
  error,
  multiline = false,
  style,
  ...inputProps
}: TextInputProps & {
  label: string;
  hint?: string;
  error?: string;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.wrapper}>
      <AppText variant="subhead" style={styles.label}>
        {label}
      </AppText>
      <TextInput
        placeholderTextColor={colors.muted}
        multiline={multiline}
        textAlignVertical={multiline ? "top" : "center"}
        accessibilityLabel={label}
        onFocus={(e) => {
          setFocused(true);
          inputProps.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          inputProps.onBlur?.(e);
        }}
        style={[
          styles.input,
          multiline && styles.multiline,
          focused && styles.focused,
          error ? styles.errored : undefined,
          inputProps.editable === false && styles.readOnly,
          style,
        ]}
        {...inputProps}
      />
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
  input: {
    minHeight: touch.min,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    fontFamily: fonts.regular,
    fontSize: sizes.md,
    color: colors.ink,
  },
  multiline: {
    minHeight: 96,
  },
  focused: {
    borderColor: colors.board,
    borderWidth: 1.5,
  },
  errored: {
    borderColor: colors.danger,
  },
  readOnly: {
    backgroundColor: colors.page,
    color: colors.muted,
  },
});
