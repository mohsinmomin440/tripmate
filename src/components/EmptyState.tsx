import { StyleSheet, View } from "react-native";
import { colors, gradients, radius, spacing } from "../theme";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { Icon, type IconName } from "./Icon";

export function EmptyState({
  icon = "explore",
  title,
  message,
  actionLabel,
  onAction,
}: {
  icon?: IconName;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.container}>
      <View style={styles.badge}>
        <Icon name={icon} size={32} color={colors.ink} />
      </View>
      <AppText variant="title" style={styles.center}>
        {title}
      </AppText>
      {message ? (
        <AppText variant="subhead" color={colors.muted} style={styles.center}>
          {message}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <Button title={actionLabel} onPress={onAction} style={styles.button} />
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
    width: 68,
    height: 68,
    borderRadius: radius.pill,
    backgroundImage: gradients.action,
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
