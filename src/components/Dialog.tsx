import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { colors, radius, shadows, spacing } from "../theme";
import { AppText } from "./AppText";
import { Button, type ButtonVariant } from "./Button";

export type DialogAction = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  busy?: boolean;
};

export function Dialog({
  visible,
  title,
  message,
  actions,
  onDismiss,
}: {
  visible: boolean;
  title: string;
  message: string;
  actions: DialogAction[];
  onDismiss: () => void;
}) {
  const reduced = useReducedMotion();

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType={reduced ? "none" : "fade"}
      onRequestClose={onDismiss}
    >
      <View style={styles.root}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss dialog"
          style={styles.backdrop}
          onPress={onDismiss}
        />
        <View style={styles.card} accessibilityViewIsModal>
          <AppText variant="title">{title}</AppText>
          <AppText variant="body" color={colors.muted}>
            {message}
          </AppText>
          <View style={styles.actions}>
            {actions.map((action) => (
              <Button
                key={action.label}
                title={action.label}
                variant={action.variant ?? "outline"}
                busy={action.busy}
                onPress={action.onPress}
              />
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: "center",
    padding: spacing.lg,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    padding: spacing.lg,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.line,
    boxShadow: shadows.raised,
  },
  actions: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});
