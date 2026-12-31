import { StyleSheet, View } from "react-native";
import { colors, radius, spacing } from "../theme";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { Icon } from "./Icon";

export function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
  retryLabel = "Try again",
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <View style={styles.container}>
      <View style={styles.badge}>
        <Icon name="error-outline" size={28} color={colors.danger} />
      </View>
      <AppText variant="headline" style={styles.center}>
        {title}
      </AppText>
      <AppText
        variant="subhead"
        color={colors.muted}
        selectable
        style={styles.center}
      >
        {message}
      </AppText>
      {onRetry ? (
        <Button
          title={retryLabel}
          variant="outline"
          onPress={onRetry}
          style={styles.button}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
    gap: spacing.sm,
  },
  badge: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.dangerSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  center: {
    textAlign: "center",
  },
  button: {
    marginTop: spacing.sm,
    minWidth: 160,
  },
});
