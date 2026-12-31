import type { BottomTabBarProps } from "expo-router/js-tabs";
import { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, fonts, gradients, motion, shadows, spacing } from "../theme";

const BAR_HEIGHT = 66;

function useBottomGap() {
  const { bottom } = useSafeAreaInsets();
  // A gesture bar is mostly empty; three-button navigation needs a gap.
  if (bottom > 30) return bottom + spacing.sm;
  return bottom > 0 ? bottom : 10;
}

/** Space a tab screen leaves free at the bottom, so the bar covers nothing. */
export function useTabBarSpace() {
  return BAR_HEIGHT + useBottomGap() + spacing.md;
}

// Reanimated turns this off by itself when the phone asks for less motion.
const fade = { duration: motion.tab, easing: Easing.out(Easing.quad) };

/** 0 to 1 as the tab becomes the selected one. */
function useFade(focused: boolean) {
  const progress = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    progress.set(withTiming(focused ? 1 : 0, fade));
  }, [focused, progress]);
  return progress;
}

function Pill({ visible }: { visible: boolean }) {
  const progress = useFade(visible);
  const opacity = useAnimatedStyle(() => ({ opacity: progress.get() }));
  return <Animated.View style={[styles.pill, opacity]} />;
}

function Label({ title, focused }: { title?: string; focused: boolean }) {
  const progress = useFade(focused);
  const color = useAnimatedStyle(() => ({
    color: interpolateColor(progress.get(), [0, 1], [colors.muted, colors.ink]),
  }));
  return (
    <Animated.Text
      numberOfLines={1}
      maxFontSizeMultiplier={1.2}
      style={[
        styles.label,
        { fontFamily: focused ? fonts.heavy : fonts.semiBold },
        color,
      ]}
    >
      {title}
    </Animated.Text>
  );
}

/**
 * A capsule that floats over the screen. Every tab has the same width and size,
 * selected or not: only the pill behind the icon and the label colour fade.
 */
export function FloatingTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
}: BottomTabBarProps) {
  const bottom = useBottomGap();

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      <View style={styles.bar} accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const { title, tabBarIcon } = descriptors[route.key]!.options;
          const color = focused ? colors.ink : colors.muted;

          return (
            <Pressable
              key={route.name} // route.key changes when a tab first opens
              accessibilityRole="tab"
              accessibilityLabel={title}
              accessibilityState={{ selected: focused }}
              style={styles.item}
              onPress={() => {
                const event = emitter.emit({
                  type: "tabPress",
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) {
                  navigateToTab(route.key);
                }
              }}
            >
              <View style={styles.icon}>
                <Pill visible={focused} />
                {tabBarIcon?.({ focused, color, size: 23 })}
              </View>
              <Label title={title} focused={focused} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: spacing.base,
    right: spacing.base,
    alignItems: "center",
  },
  bar: {
    width: "100%",
    maxWidth: 560,
    height: BAR_HEIGHT,
    flexDirection: "row",
    paddingHorizontal: spacing.xs,
    borderRadius: 28,
    borderWidth: 1.2,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    boxShadow: shadows.floating,
  },
  item: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  icon: {
    width: 52,
    height: 29,
    alignItems: "center",
    justifyContent: "center",
  },
  pill: {
    ...StyleSheet.absoluteFill,
    borderRadius: 15,
    backgroundImage: gradients.action,
  },
  label: {
    fontSize: 12,
    lineHeight: 16,
  },
});
