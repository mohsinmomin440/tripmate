import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { colors, fonts, gradients, sizes, spacing } from "../theme";
import { AppText } from "./AppText";

/** A roadside milestone: a yellow rounded cap over a white stone. */
export function Milestone({
  cap,
  title,
  detail,
  active,
  style,
}: {
  cap: string;
  title: string;
  detail?: string;
  active: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.stone, !active && styles.quietStone, style]}>
      <View style={[styles.cap, active ? styles.activeCap : styles.quietCap]}>
        <AppText variant="caption" style={styles.capText} numberOfLines={1}>
          {cap}
        </AppText>
      </View>
      <View style={styles.body}>
        <AppText variant="subhead" style={styles.title} numberOfLines={1}>
          {title}
        </AppText>
        {detail ? (
          <AppText variant="caption" style={styles.detail} numberOfLines={1}>
            {detail}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stone: {
    minWidth: 84,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  quietStone: {
    backgroundColor: colors.boardSoft,
  },
  cap: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
    alignItems: "center",
  },
  activeCap: {
    backgroundImage: gradients.action,
  },
  quietCap: {
    backgroundColor: colors.boardFaint,
  },
  capText: {
    fontFamily: fonts.bold,
    color: colors.ink,
  },
  body: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
    alignItems: "center",
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: sizes.sm,
    color: colors.ink,
  },
  detail: {
    color: colors.muted,
  },
});
