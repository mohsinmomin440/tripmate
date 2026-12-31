import {
  Pressable,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { colors, radius, touch } from "../theme";
import { Icon, type IconName } from "./Icon";

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  onBoard = false,
  color = onBoard ? colors.onAccent : colors.ink,
  size = 24,
  disabled = false,
  style,
}: {
  icon: IconName;
  accessibilityLabel: string;
  onPress?: () => void;
  onBoard?: boolean; // on a green board: white icon
  color?: string;
  size?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.base,
        pressed &&
          !disabled &&
          (onBoard ? styles.pressedOnBoard : styles.pressed),
        disabled && styles.disabled,
        style,
      ]}
    >
      <Icon name={icon} size={size} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minWidth: touch.min,
    minHeight: touch.min,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: {
    backgroundColor: colors.boardSoft,
  },
  pressedOnBoard: {
    backgroundColor: colors.onAccentPressed,
  },
  disabled: {
    opacity: 0.4,
  },
});
