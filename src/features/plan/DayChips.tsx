import { Pressable, ScrollView, StyleSheet } from "react-native";
import { Milestone } from "../../components";
import { dateOfDay, dayCount } from "../../core/plan";
import type { Rows } from "../../core/rows";
import { formatDayChipDate } from "../../core/trips";
import { colors, spacing } from "../../theme";

export function DayChips({
  trip,
  selectedDay,
  onSelect,
  includeIdeas = true,
  ideasCount = 0,
  weatherByDate,
}: {
  trip: Rows["trips"];
  selectedDay: number | null;
  onSelect: (day: number | null) => void;
  includeIdeas?: boolean;
  ideasCount?: number;
  weatherByDate?: Record<string, string>;
}) {
  const count = dayCount(trip.start_date, trip.end_date);
  const days = Array.from({ length: count }, (_, idx) => idx + 1);

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.strip}
      contentContainerStyle={styles.content}
    >
      {days.map((day) => {
        const iso = dateOfDay(trip.start_date, day);
        const dateText = formatDayChipDate(iso);
        const weatherText = weatherByDate?.[iso];
        return (
          <DayStone
            key={day}
            cap={`Day ${day}`}
            title={dateText}
            detail={weatherText}
            active={selectedDay === day}
            onPress={() => onSelect(day)}
          />
        );
      })}
      {includeIdeas ? (
        <DayStone
          cap="Ideas"
          title={ideasCount > 0 ? `${ideasCount} saved` : "None yet"}
          active={selectedDay === null}
          onPress={() => onSelect(null)}
        />
      ) : null}
    </ScrollView>
  );
}

function DayStone({
  onPress,
  ...stone
}: {
  cap: string;
  title: string;
  detail?: string;
  active: boolean;
  onPress: () => void;
}) {
  const label = [stone.cap, stone.title, stone.detail].filter(Boolean);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label.join(", ")}
      accessibilityState={{ selected: stone.active }}
      onPress={onPress}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Milestone {...stone} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  strip: {
    flexGrow: 0,
    backgroundColor: colors.boardDeep, // the header gradient ends in this colour
  },
  content: {
    paddingHorizontal: spacing.base,
    paddingTop: spacing.xs,
    gap: spacing.sm,
    alignItems: "flex-end", // stones stand on the edge of the road
  },
  pressed: {
    opacity: 0.8,
  },
});
