import { Pressable, StyleSheet, View } from "react-native";
import Sortable from "react-native-sortables";
import { AppText, Icon, IconButton } from "../../components";
import type { Rows } from "../../core/rows";
import {
  colors,
  fonts,
  radius,
  shadows,
  sizes,
  spacing,
  touch,
} from "../../theme";

export function StopRow({
  stop,
  number,
  isFirst,
  isLast,
  isIdeas,
  timeOutOfOrder,
  legLabel,
  onPress,
  onMenuPress,
}: {
  stop: Rows["stops"];
  number: number;
  isFirst: boolean;
  isLast: boolean;
  isIdeas: boolean;
  timeOutOfOrder: boolean;
  legLabel?: string | null;
  onPress: () => void;
  onMenuPress: () => void;
}) {
  const hasLocation = stop.lat !== null && stop.lng !== null;
  const lineColor = isIdeas ? colors.line : colors.board;

  return (
    <View style={styles.rowWrap}>
      <View style={styles.mainRow}>
        <View style={styles.gutter} accessibilityElementsHidden>
          <View
            style={[
              styles.lineSegment,
              { backgroundColor: isFirst ? "transparent" : lineColor },
            ]}
          />
          <View style={[styles.pin, isIdeas ? styles.ideaPin : styles.dayPin]}>
            {isIdeas ? (
              <Icon name="lightbulb-outline" size={16} color={colors.board} />
            ) : (
              <AppText variant="caption" style={styles.pinNumber}>
                {number}
              </AppText>
            )}
          </View>
          <View
            style={[
              styles.lineSegment,
              { backgroundColor: isLast ? "transparent" : lineColor },
            ]}
          />
        </View>

        <View style={styles.cardSlot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${isIdeas ? "Idea" : `Stop ${number}`}: ${stop.name}${stop.start_time ? `, at ${stop.start_time}` : ""}`}
            onPress={onPress}
            style={({ pressed }) => [
              styles.card,
              pressed && styles.cardPressed,
            ]}
          >
            <View style={styles.cardBody}>
              <View style={styles.topLine}>
                <AppText
                  variant="headline"
                  style={styles.name}
                  numberOfLines={2}
                >
                  {stop.name}
                </AppText>
                <View style={styles.controls}>
                  <Sortable.Handle>
                    <View
                      accessible
                      accessibilityRole="button"
                      accessibilityLabel={`Drag to reorder ${stop.name}`}
                      style={styles.handle}
                    >
                      <Icon
                        name="drag-indicator"
                        size={22}
                        color={colors.muted}
                      />
                    </View>
                  </Sortable.Handle>
                  <IconButton
                    icon="more-vert"
                    accessibilityLabel={`Options for ${stop.name}`}
                    onPress={onMenuPress}
                    color={colors.muted}
                  />
                </View>
              </View>

              {stop.start_time || !hasLocation ? (
                <View style={styles.metaRow}>
                  {stop.start_time ? (
                    <View style={styles.metaItem}>
                      <Icon
                        name="schedule"
                        size={14}
                        color={timeOutOfOrder ? colors.danger : colors.board}
                      />
                      <AppText
                        variant="caption"
                        color={timeOutOfOrder ? colors.danger : colors.ink}
                        style={styles.timeText}
                      >
                        {stop.start_time}
                        {timeOutOfOrder ? " · earlier than above" : ""}
                      </AppText>
                    </View>
                  ) : null}
                  {!hasLocation ? (
                    <View style={styles.metaItem}>
                      <Icon
                        name="location-off"
                        size={14}
                        color={colors.muted}
                      />
                      <AppText variant="caption">Not on the map</AppText>
                    </View>
                  ) : null}
                </View>
              ) : null}

              {stop.note ? (
                <AppText
                  variant="subhead"
                  color={colors.muted}
                  numberOfLines={2}
                >
                  {stop.note}
                </AppText>
              ) : null}
            </View>
          </Pressable>
        </View>
      </View>

      {!isLast ? (
        <View style={styles.connectorRow}>
          <View style={styles.gutter}>
            <View
              style={[styles.connectorLine, { backgroundColor: lineColor }]}
            />
          </View>
          {legLabel ? (
            <View style={styles.legBadge}>
              <Icon name="directions-car" size={14} color={colors.ink} />
              <AppText
                variant="caption"
                color={colors.ink}
                style={styles.legText}
              >
                {legLabel}
              </AppText>
            </View>
          ) : (
            <View style={styles.spacer} />
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  rowWrap: {
    width: "100%",
  },
  mainRow: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  gutter: {
    width: 36,
    alignItems: "center",
    marginRight: spacing.sm,
  },
  lineSegment: {
    flex: 1,
    width: 4,
    marginVertical: -1,
  },
  pin: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  dayPin: {
    backgroundColor: colors.boardDeep,
  },
  ideaPin: {
    backgroundColor: colors.boardSoft,
    borderColor: colors.board,
  },
  pinNumber: {
    color: colors.marigold,
    fontFamily: fonts.heavy,
    fontSize: sizes.sm,
  },
  cardSlot: {
    flex: 1,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    paddingLeft: spacing.base,
    paddingRight: spacing.xs,
    paddingVertical: spacing.sm,
    boxShadow: shadows.card,
  },
  cardPressed: {
    backgroundColor: colors.boardSoft,
  },
  cardBody: {
    gap: spacing.xs,
  },
  topLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  name: {
    flex: 1,
  },
  controls: {
    flexDirection: "row",
    alignItems: "center",
  },
  handle: {
    minWidth: touch.min,
    minHeight: touch.min,
    alignItems: "center",
    justifyContent: "center",
  },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.md,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  timeText: {
    fontFamily: fonts.semiBold,
  },
  connectorRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  connectorLine: {
    width: 4,
    minHeight: 16,
    flex: 1,
    marginVertical: -1,
  },
  spacer: {
    height: 12,
  },
  legBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    marginVertical: spacing.sm,
    backgroundColor: colors.marigoldSoft,
    borderRadius: radius.pill,
  },
  legText: {
    fontFamily: fonts.semiBold,
  },
});
