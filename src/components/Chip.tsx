import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { colors, fonts, radius, sizes, spacing, touch } from "../theme";
import { AppText } from "./AppText";
import { Icon, type IconName } from "./Icon";

export function Chip({
  label,
  subLabel,
  selected = false,
  onPress,
  icon,
  style,
  accessibilityLabel,
}: {
  label: string;
  subLabel?: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        accessibilityLabel ?? (subLabel ? `${label}, ${subLabel}` : label)
      }
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        selected ? styles.selected : styles.unselected,
        pressed && styles.pressed,
        style,
      ]}
    >
      <View style={styles.row}>
        {icon ? (
          <Icon
            name={icon}
            size={16}
            color={selected ? colors.onAccent : colors.muted}
          />
        ) : null}
        <View style={styles.texts}>
          <AppText
            variant="subhead"
            style={[styles.label, selected && styles.selectedLabel]}
            numberOfLines={1}
          >
            {label}
          </AppText>
          {subLabel ? (
            <AppText
              variant="caption"
              style={[styles.subLabel, selected && styles.selectedSubLabel]}
              numberOfLines={1}
            >
              {subLabel}
            </AppText>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: touch.min,
    borderRadius: radius.card,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    justifyContent: "center",
  },
  unselected: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
  },
  selected: {
    backgroundColor: colors.board,
    borderColor: colors.board,
  },
  pressed: {
    opacity: 0.8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  texts: {
    alignItems: "flex-start",
  },
  label: {
    fontFamily: fonts.semiBold,
    fontSize: sizes.sm,
    color: colors.ink,
  },
  selectedLabel: {
    color: colors.onAccent,
  },
  subLabel: {
    fontSize: sizes.xs,
    color: colors.muted,
  },
  selectedSubLabel: {
    color: colors.boardFaint,
  },
});
