import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  AppText,
  Button,
  EmptyState,
  useTabBarSpace,
  useToast,
} from "../../components";
import { legLabelsForDayStops, mapPinsForDay } from "../../core/map";
import { dayCount } from "../../core/plan";
import type { Rows } from "../../core/rows";
import {
  moveStopToDay,
  numberedStops,
  outOfOrderTimeIds,
  reorderStopByStep,
} from "../../core/stops";
import { localTodayIso, tripStatus } from "../../core/trips";
import { colors, spacing } from "../../theme";
import { useDayRoute } from "../map/routeCache";
import { useTripWeather } from "../map/weatherCache";
import { useRows, useStore } from "../session";
import { useTripContext } from "../trips/TripContext";
import { DayChips } from "./DayChips";
import { DayList } from "./DayList";
import { StopMenuSheet } from "./StopMenuSheet";
import { StopRow } from "./StopRow";

function initialSelectedDay(trip: Rows["trips"]): number {
  const today = localTodayIso();
  if (tripStatus(trip, today) === "current") {
    return dayCount(trip.start_date, today);
  }
  return 1;
}

export function PlanScreen() {
  const tabBarSpace = useTabBarSpace();
  const router = useRouter();
  const toast = useToast();
  const store = useStore();
  const { trip } = useTripContext();
  const allStops = useRows("stops", trip.id);

  const maxDay = dayCount(trip.start_date, trip.end_date);
  const [selectedDay, setSelectedDay] = useState<number | null>(() =>
    initialSelectedDay(trip),
  );
  const [menuStopId, setMenuStopId] = useState<string | null>(null);

  const activeDay =
    selectedDay !== null && selectedDay > maxDay ? 1 : selectedDay;

  const ideasCount = allStops.filter((s) => s.day === null).length;
  const numbered = numberedStops(allStops, activeDay);
  const dayStops = numbered.map((item) => item.stop);
  const outOfOrder = outOfOrderTimeIds(dayStops);

  // Read cached route only; routes are fetched on the Map tab.
  const locatedPoints = mapPinsForDay(allStops, activeDay).map((p) => ({
    lat: p.lat,
    lng: p.lng,
  }));
  const { route } = useDayRoute(store, locatedPoints, false);
  const legLabels =
    activeDay === null ? [] : legLabelsForDayStops(dayStops, route);

  const { weatherByDate, staleNotice } = useTripWeather(store, trip, allStops);

  const menuIndex = menuStopId
    ? dayStops.findIndex((s) => s.id === menuStopId)
    : -1;
  const menuStop = menuIndex >= 0 ? dayStops[menuIndex] : null;

  function applyMoves(
    moves: { id: string; day: number | null; position: number }[],
  ) {
    if (moves.length === 0) return;
    store.batch(() => {
      for (const { id, ...change } of moves) {
        const entry = store.get("stops", id);
        if (entry) store.save("stops", { ...entry.data, ...change });
      }
    });
  }

  function deleteStop(stop: Rows["stops"]) {
    const latest = store.get("stops", stop.id)?.data ?? stop;
    const deletedAt = new Date().toISOString();
    store.batch(() => {
      store.save("stops", { ...latest, deleted_at: deletedAt });
    });
    toast.show(`Removed "${latest.name}".`, {
      undo: () => {
        const current = store.get("stops", stop.id)?.data ?? latest;
        store.batch(() => {
          store.save("stops", { ...current, deleted_at: null });
        });
      },
    });
  }

  function openAddStop() {
    router.push({
      pathname: "/stop/edit",
      params: {
        tripId: trip.id,
        day: activeDay === null ? "ideas" : String(activeDay),
      },
    });
  }

  function openEditStop(stopId: string) {
    router.push({
      pathname: "/stop/edit",
      params: {
        tripId: trip.id,
        stopId,
      },
    });
  }

  return (
    <View style={styles.root}>
      <DayChips
        trip={trip}
        selectedDay={activeDay}
        onSelect={setSelectedDay}
        includeIdeas
        ideasCount={ideasCount}
        weatherByDate={weatherByDate}
      />

      {staleNotice ? (
        <View style={styles.staleBar}>
          <AppText variant="caption" color={colors.muted}>
            {staleNotice}
          </AppText>
        </View>
      ) : null}

      {dayStops.length === 0 ? (
        <View style={[styles.emptyWrap, { paddingBottom: tabBarSpace }]}>
          <EmptyState
            icon={activeDay === null ? "lightbulb-outline" : "place"}
            title={
              activeDay === null
                ? "No ideas yet"
                : `No stops on Day ${activeDay}`
            }
            message={
              activeDay === null
                ? "Save places you might want to visit before putting them on a day."
                : "Add places along your route for this day."
            }
            actionLabel="Add stop"
            onAction={openAddStop}
          />
        </View>
      ) : (
        <>
          <View style={styles.listWrap}>
            <DayList
              store={store}
              day={activeDay}
              stops={dayStops}
              renderStop={(stop, index) => (
                <StopRow
                  stop={stop}
                  number={index + 1}
                  isFirst={index === 0}
                  isLast={index === dayStops.length - 1}
                  isIdeas={activeDay === null}
                  timeOutOfOrder={outOfOrder.has(stop.id)}
                  legLabel={legLabels[index] ?? null}
                  onPress={() => openEditStop(stop.id)}
                  onMenuPress={() => setMenuStopId(stop.id)}
                />
              )}
            />
          </View>
          <View style={[styles.footer, { paddingBottom: tabBarSpace }]}>
            <Button title="Add stop" icon="add" onPress={openAddStop} />
          </View>
        </>
      )}

      <StopMenuSheet
        stop={menuStop}
        trip={trip}
        canMoveUp={menuIndex > 0}
        canMoveDown={menuIndex >= 0 && menuIndex < dayStops.length - 1}
        onClose={() => setMenuStopId(null)}
        onMoveUp={() => {
          if (!menuStop) return;
          applyMoves(reorderStopByStep(allStops, menuStop.id, activeDay, -1));
        }}
        onMoveDown={() => {
          if (!menuStop) return;
          applyMoves(reorderStopByStep(allStops, menuStop.id, activeDay, 1));
        }}
        onMoveToDay={(targetDay) => {
          if (!menuStop) return;
          applyMoves(moveStopToDay(allStops, menuStop.id, targetDay));
          toast.show(
            targetDay === null
              ? `Moved "${menuStop.name}" to Ideas.`
              : `Moved "${menuStop.name}" to Day ${targetDay}.`,
          );
        }}
        onEdit={() => {
          if (menuStop) openEditStop(menuStop.id);
        }}
        onDelete={() => {
          if (menuStop) deleteStop(menuStop);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.page,
  },
  staleBar: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.xs,
  },
  emptyWrap: {
    flex: 1,
    justifyContent: "center",
  },
  listWrap: {
    flex: 1,
  },
  footer: {
    backgroundColor: colors.page,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
  },
});
