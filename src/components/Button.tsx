import { Image, type ImageSource } from "expo-image";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import {
  colors,
  fonts,
  gradients,
  motion,
  radius,
  shadows,
  sizes,
  spacing,
  touch,
} from "../theme";
import { AppText } from "./AppText";
import { Icon, type IconName } from "./Icon";

export type ButtonVariant =
  | "main"
  | "outline"
  | "onBoard"
  | "light"
  | "dark"
  | "danger"
  | "dangerQuiet"
  | "busy";

const TEXT_COLOR = {
  main: colors.ink,
  outline: colors.board,
  onBoard: colors.onAccent,
  light: colors.ink,
  dark: colors.onAccent,
  danger: colors.onAccent,
  dangerQuiet: colors.danger,
} as const;

export function Button({
  title,
  onPress,
  variant = "main",
  busy = false,
  disabled = false,
  icon,
  logo,
  style,
  accessibilityLabel,
}: {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  busy?: boolean;
  disabled?: boolean;
  icon?: IconName;
  logo?: ImageSource | number; // a brand mark in its own colours
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const isBusy = busy || variant === "busy";
  const isDisabled = disabled || isBusy;
  const effectiveVariant = variant === "busy" ? "main" : variant;
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const textColor = TEXT_COLOR[effectiveVariant];

  return (
    <Animated.View style={[animatedStyle, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        accessibilityState={{ disabled: isDisabled, busy: isBusy }}
        disabled={isDisabled}
        onPress={onPress}
        onPressIn={() => {
          if (!reduced) scale.set(withTiming(0.97, { duration: motion.press }));
        }}
        onPressOut={() => {
          if (!reduced) scale.set(withTiming(1, { duration: motion.press }));
        }}
        style={({ pressed }) => [
          styles.base,
          styles[effectiveVariant],
          pressed && !isDisabled && styles[`${effectiveVariant}Pressed`],
          isDisabled && styles.disabled,
        ]}
      >
        <View style={styles.content}>
          {isBusy ? (
            <ActivityIndicator size="small" color={textColor} />
          ) : logo ? (
            <Image source={logo} style={styles.logo} contentFit="contain" />
          ) : icon ? (
            <Icon name={icon} size={20} color={textColor} />
          ) : null}
          <AppText
            variant="headline"
            style={[styles.label, { color: textColor }]}
          >
            {title}
          </AppText>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: touch.button,
    borderRadius: radius.card,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    justifyContent: "center",
    alignItems: "center",
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  main: {
    backgroundImage: gradients.action,
    boxShadow: shadows.action,
  },
  mainPressed: {
    backgroundImage: gradients.actionPressed,
  },
  outline: {
    backgroundColor: colors.boardSoft,
  },
  outlinePressed: {
    backgroundColor: colors.boardFaint,
  },
  onBoard: {
    borderWidth: 1.5,
    borderColor: colors.onAccent,
  },
  onBoardPressed: {
    backgroundColor: colors.onAccentPressed,
  },
  light: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  lightPressed: {
    backgroundColor: colors.boardSoft,
  },
  dark: {
    backgroundColor: colors.ink,
  },
  darkPressed: {
    opacity: 0.85,
  },
  danger: {
    backgroundImage: gradients.danger,
  },
  dangerPressed: {
    backgroundImage: gradients.dangerPressed,
  },
  dangerQuiet: {
    backgroundColor: colors.dangerSoft,
  },
  dangerQuietPressed: {
    opacity: 0.8,
  },
  logo: {
    width: 20,
    height: 20,
  },
  disabled: {
    opacity: 0.5,
    boxShadow: "none",
  },
  label: {
    fontFamily: fonts.bold,
    fontSize: sizes.md,
    textAlign: "center",
  },
});
