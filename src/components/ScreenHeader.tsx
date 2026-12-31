import { StatusBar } from "expo-status-bar";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, gradients, spacing } from "../theme";
import { AppText } from "./AppText";
import { IconButton } from "./IconButton";

export function ScreenHeader({
  title,
  subtitle,
  onBack,
  right,
  plain = false,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
  plain?: boolean; // no green board, for the home list
}) {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.header,
        !plain && styles.board,
        { paddingTop: insets.top + (plain ? spacing.base : spacing.sm) },
      ]}
    >
      <StatusBar style={plain ? "dark" : "light"} />
      {onBack ? (
        <IconButton
          icon="arrow-back"
          accessibilityLabel="Go back"
          onPress={onBack}
          onBoard={!plain}
          style={styles.back}
        />
      ) : null}
      <View style={[styles.titles, !onBack && styles.noBack]}>
        <AppText
          variant={plain ? "display" : "title"}
          color={plain ? colors.ink : colors.onAccent}
          numberOfLines={2}
        >
          {title}
        </AppText>
        {subtitle ? (
          <AppText
            variant="caption"
            color={plain ? colors.muted : colors.boardFaint}
            numberOfLines={2}
          >
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingBottom: spacing.md,
    paddingRight: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  board: {
    backgroundImage: gradients.board,
  },
  back: {
    marginLeft: spacing.xs,
  },
  titles: {
    flex: 1,
    gap: 2,
  },
  noBack: {
    paddingLeft: spacing.base,
  },
  right: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
});
