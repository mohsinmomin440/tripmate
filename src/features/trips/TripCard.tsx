import { Pressable, StyleSheet, View } from "react-native";
import { AppText, Card, Icon, Milestone } from "../../components";
import type { Rows } from "../../core/rows";
import {
  formatDateRange,
  formatShortDate,
  tripDayLabel,
  type TripStatus,
} from "../../core/trips";
import {
  colors,
  fonts,
  gradients,
  radius,
  shadows,
  spacing,
} from "../../theme";

type TripCardProps = {
  trip: Rows["trips"];
  status: TripStatus;
  todayIso: string;
  onPress: () => void;
};

export function TripCard(props: TripCardProps) {
  return props.status === "current" ? (
    <CurrentTrip {...props} />
  ) : (
    <OtherTrip {...props} />
  );
}

/** The trip happening now, drawn as a highway board. */
function CurrentTrip({ trip, todayIso, onPress }: TripCardProps) {
  const label = tripDayLabel(trip, todayIso);
  const dates = formatDateRange(trip.start_date, trip.end_date);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${trip.name}, ${dates}, ${label}`}
      onPress={onPress}
      style={({ pressed }) => [styles.board, pressed && styles.boardPressed]}
    >
      <View style={styles.boardFrame}>
        <View style={styles.dayTag}>
          <AppText variant="subhead" style={styles.dayText}>
            {label}
          </AppText>
        </View>
        <AppText variant="display" color={colors.onAccent} numberOfLines={2}>
          {trip.name}
        </AppText>
        {trip.destination ? (
          <View style={styles.destination}>
            <Icon name="arrow-upward" size={20} color={colors.marigold} />
            <AppText
              variant="headline"
              color={colors.onAccent}
              numberOfLines={1}
              style={styles.fill}
            >
              {trip.destination}
            </AppText>
          </View>
        ) : null}
        <AppText variant="subhead" color={colors.boardFaint}>
          {dates}
        </AppText>
      </View>
    </Pressable>
  );
}

function OtherTrip({ trip, status, todayIso, onPress }: TripCardProps) {
  const label = tripDayLabel(trip, todayIso);
  const dates = formatDateRange(trip.start_date, trip.end_date);
  const [day, month] = formatShortDate(trip.start_date).split(" ");

  return (
    <Card
      onPress={onPress}
      accessibilityLabel={`${trip.name}, ${dates}, ${label}`}
      style={styles.row}
    >
      <Milestone
        cap={month}
        title={day}
        active={status === "upcoming"}
        style={styles.stone}
      />
      <View style={styles.fill}>
        <AppText variant="title" numberOfLines={2}>
          {trip.name}
        </AppText>
        {trip.destination ? (
          <AppText variant="subhead" numberOfLines={1}>
            {trip.destination}
          </AppText>
        ) : null}
        <AppText variant="subhead">{label}</AppText>
      </View>
      <Icon name="chevron-right" size={24} color={colors.muted} />
    </Card>
  );
}

const styles = StyleSheet.create({
  board: {
    backgroundImage: gradients.board,
    borderRadius: radius.sheet,
    padding: spacing.sm,
    boxShadow: shadows.raised,
  },
  boardPressed: {
    opacity: 0.9,
  },
  boardFrame: {
    borderWidth: 2,
    borderColor: colors.onAccent,
    borderRadius: radius.card,
    padding: spacing.base,
    gap: spacing.xs,
  },
  dayTag: {
    alignSelf: "flex-start",
    backgroundColor: colors.marigold,
    borderRadius: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    marginBottom: spacing.sm,
  },
  dayText: {
    fontFamily: fonts.bold,
    color: colors.ink,
  },
  destination: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.base,
  },
  stone: {
    minWidth: 64,
    borderWidth: 1,
    borderColor: colors.line,
  },
  fill: {
    flex: 1,
  },
});
