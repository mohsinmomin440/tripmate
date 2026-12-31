import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText, Icon, Sheet, type IconName } from "../../components";
import { dateOfDay, dayCount } from "../../core/plan";
import type { Rows } from "../../core/rows";
import { formatShortDate } from "../../core/trips";
import { colors, fonts, radius, spacing, touch } from "../../theme";

function ActionRow({
  icon,
  label,
  danger = false,
  onPress,
}: {
  icon: IconName;
  label: string;
  danger?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.actionRow, pressed && styles.pressed]}
    >
      <Icon name={icon} size={22} color={danger ? colors.danger : colors.ink} />
      <AppText
        variant="body"
        color={danger ? colors.danger : colors.ink}
        style={styles.actionLabel}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

export function StopMenuSheet({
  stop,
  trip,
  canMoveUp,
  canMoveDown,
  onClose,
  onMoveUp,
  onMoveDown,
  onMoveToDay,
  onEdit,
  onDelete,
}: {
  stop: Rows["stops"] | null;
  trip: Rows["trips"];
  canMoveUp: boolean;
  canMoveDown: boolean;
  onClose: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onMoveToDay: (targetDay: number | null) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [pickingDay, setPickingDay] = useState(false);

  if (!stop) return null;

  const totalDays = dayCount(trip.start_date, trip.end_date);
  const days = Array.from({ length: totalDays }, (_, idx) => idx + 1);

  function closeAll() {
    setPickingDay(false);
    onClose();
  }

  return (
    <Sheet
      visible={Boolean(stop)}
      title={pickingDay ? `Move "${stop.name}" to` : stop.name}
      onClose={closeAll}
    >
      {pickingDay ? (
        <View style={styles.list}>
          {days.map((d) => {
            if (d === stop.day) return null;
            return (
              <ActionRow
                key={d}
                icon="event"
                label={`Day ${d} · ${formatShortDate(dateOfDay(trip.start_date, d))}`}
                onPress={() => {
                  closeAll();
                  onMoveToDay(d);
                }}
              />
            );
          })}
          {stop.day !== null ? (
            <ActionRow
              icon="lightbulb-outline"
              label="Ideas (unscheduled)"
              onPress={() => {
                closeAll();
                onMoveToDay(null);
              }}
            />
          ) : null}
          <ActionRow
            icon="arrow-back"
            label="Back"
            onPress={() => setPickingDay(false)}
          />
        </View>
      ) : (
        <View style={styles.list}>
          {canMoveUp ? (
            <ActionRow
              icon="arrow-upward"
              label="Move up"
              onPress={() => {
                closeAll();
                onMoveUp();
              }}
            />
          ) : null}
          {canMoveDown ? (
            <ActionRow
              icon="arrow-downward"
              label="Move down"
              onPress={() => {
                closeAll();
                onMoveDown();
              }}
            />
          ) : null}
          <ActionRow
            icon="swap-horiz"
            label="Move to day"
            onPress={() => setPickingDay(true)}
          />
          <ActionRow
            icon="edit"
            label="Edit stop"
            onPress={() => {
              closeAll();
              onEdit();
            }}
          />
          <ActionRow
            icon="delete"
            label="Delete stop"
            danger
            onPress={() => {
              closeAll();
              onDelete();
            }}
          />
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing.xs,
  },
  actionRow: {
    minHeight: touch.min,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.card,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  pressed: {
    backgroundColor: colors.boardSoft,
  },
  actionLabel: {
    flex: 1,
    fontFamily: fonts.semiBold,
  },
});
