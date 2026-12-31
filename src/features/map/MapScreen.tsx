import { useIsFocused, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import {
  AppText,
  Button,
  Card,
  Icon,
  IconButton,
  Sheet,
  useTabBarSpace,
} from "../../components";
import {
  formatDistance,
  formatDuration,
  mapPinsForDay,
  offlineAreaForStops,
  searchBiasForTrip,
} from "../../core/map";
import { dayCount } from "../../core/plan";
import type { Rows } from "../../core/rows";
import { localTodayIso, tripStatus } from "../../core/trips";
import { colors, fonts, radius, shadows, sizes, spacing } from "../../theme";
import { DayChips } from "../plan/DayChips";
import { useRows, useStore } from "../session";
import { useTripContext } from "../trips/TripContext";
import { TripMap } from "./TripMap";
import { useTripOfflineMap } from "./offlinePacks";
import { useDayRoute } from "./routeCache";
import { useTripWeather } from "./weatherCache";

function initialSelectedDay(trip: Rows["trips"]): number {
  const today = localTodayIso();
  if (tripStatus(trip, today) === "current") {
    return dayCount(trip.start_date, today);
  }
  return 1;
}

export function MapScreen() {
  const tabBarSpace = useTabBarSpace();
  const router = useRouter();
  const isFocused = useIsFocused();
  const store = useStore();
  const { trip } = useTripContext();
  const allStops = useRows("stops", trip.id);

  const maxDay = dayCount(trip.start_date, trip.end_date);
  const [selectedDay, setSelectedDay] = useState<number>(() =>
    initialSelectedDay(trip),
  );
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [offlineSheetOpen, setOfflineSheetOpen] = useState(false);

  const activeDay = selectedDay > maxDay ? 1 : selectedDay;
  const pins = mapPinsForDay(allStops, activeDay);
  const fallbackCenter = searchBiasForTrip(allStops) ?? null;
  const points = pins.map((p) => ({ lat: p.lat, lng: p.lng }));
  const routeResult = useDayRoute(store, points, isFocused);
  const { weatherByDate, staleNotice } = useTripWeather(store, trip, allStops);
  const offlineArea = offlineAreaForStops(allStops);
  const { offlineState, download, remove } = useTripOfflineMap(
    trip.id,
    trip.name,
  );

  const selectedPin = pins.find((p) => p.id === selectedPinId) ?? null;

  const summaryText = routeResult.statusText
    ? routeResult.statusText
    : routeResult.route && !routeResult.unavailable
      ? `${formatDuration(routeResult.route.duration)} · ${formatDistance(routeResult.route.distance)}`
      : pins.length === 0
        ? `Long-press map to add a stop to Day ${activeDay}`
        : null;

  return (
    <View style={styles.root}>
      <DayChips
        trip={trip}
        selectedDay={activeDay}
        onSelect={(day) => {
          if (day !== null) {
            setSelectedDay(day);
            setSelectedPinId(null);
          }
        }}
        includeIdeas={false}
        weatherByDate={weatherByDate}
      />

      <View style={styles.mapWrap}>
        <TripMap
          pins={pins}
          line={routeResult.solidLine}
          dashedLine={routeResult.dashedLine}
          selectedId={selectedPin?.id ?? null}
          fallbackCenter={fallbackCenter}
          onPress={(id) => setSelectedPinId(id)}
          onLongPress={({ lat, lng }) => {
            router.push({
              pathname: "/stop/edit",
              params: {
                tripId: trip.id,
                day: String(activeDay),
                lat: String(lat),
                lng: String(lng),
              },
            });
          }}
        />

        {summaryText ||
        staleNotice ||
        offlineArea.ok ||
        offlineState.ready ||
        offlineState.downloading ? (
          <View pointerEvents="box-none" style={styles.topOverlay}>
            {summaryText ? (
              <View
                style={[
                  styles.pill,
                  routeResult.unavailable && styles.pillWarn,
                ]}
              >
                <Icon
                  name={
                    routeResult.unavailable
                      ? "warning-amber"
                      : pins.length === 0
                        ? "touch-app"
                        : "directions-car"
                  }
                  size={16}
                  color={routeResult.unavailable ? colors.danger : colors.board}
                />
                <AppText
                  variant="caption"
                  color={routeResult.unavailable ? colors.danger : colors.ink}
                  style={styles.pillText}
                >
                  {summaryText}
                </AppText>
              </View>
            ) : null}
            {staleNotice ? (
              <View style={styles.pill}>
                <AppText variant="caption" color={colors.muted}>
                  {staleNotice}
                </AppText>
              </View>
            ) : null}
            {offlineArea.ok ||
            offlineState.ready ||
            offlineState.downloading ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  offlineState.ready
                    ? "Offline map saved"
                    : offlineState.downloading
                      ? `Downloading offline map ${offlineState.progressPct}%`
                      : "Save offline map"
                }
                onPress={() => setOfflineSheetOpen(true)}
                style={({ pressed }) => [
                  styles.pill,
                  offlineState.ready && styles.pillGood,
                  pressed && styles.pillPressed,
                ]}
              >
                <Icon
                  name={
                    offlineState.ready
                      ? "offline-pin"
                      : offlineState.downloading
                        ? "downloading"
                        : "download-for-offline"
                  }
                  size={16}
                  color={offlineState.ready ? colors.good : colors.board}
                />
                <AppText
                  variant="caption"
                  color={offlineState.ready ? colors.good : colors.ink}
                  style={styles.pillText}
                >
                  {offlineState.downloading
                    ? `Saving map ${offlineState.progressPct}%`
                    : offlineState.ready
                      ? "Offline map ready"
                      : "Save offline map"}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {selectedPin ? (
          <View
            pointerEvents="box-none"
            style={[styles.bottomCardWrap, { bottom: tabBarSpace }]}
          >
            <Card style={styles.bottomCard}>
              <View style={styles.cardHeader}>
                <View style={styles.pinBadge}>
                  <AppText variant="caption" style={styles.pinBadgeText}>
                    {selectedPin.number}
                  </AppText>
                </View>
                <View style={styles.cardTitleWrap}>
                  <AppText variant="headline" numberOfLines={2}>
                    {selectedPin.name}
                  </AppText>
                  {selectedPin.stop.start_time ? (
                    <AppText variant="caption" color={colors.board}>
                      {selectedPin.stop.start_time}
                    </AppText>
                  ) : null}
                </View>
                <IconButton
                  icon="close"
                  accessibilityLabel="Close stop details"
                  onPress={() => setSelectedPinId(null)}
                />
              </View>
              {selectedPin.stop.note ? (
                <AppText
                  variant="subhead"
                  color={colors.muted}
                  numberOfLines={2}
                >
                  {selectedPin.stop.note}
                </AppText>
              ) : null}
              <Button
                title="Edit stop"
                variant="outline"
                icon="edit"
                onPress={() =>
                  router.push({
                    pathname: "/stop/edit",
                    params: {
                      tripId: trip.id,
                      stopId: selectedPin.id,
                    },
                  })
                }
              />
            </Card>
          </View>
        ) : null}
      </View>

      <Sheet
        visible={offlineSheetOpen}
        title="Offline map"
        onClose={() => setOfflineSheetOpen(false)}
      >
        {offlineState.ready ? (
          <>
            <AppText variant="body" color={colors.good}>
              Saved for {trip.name}.
            </AppText>
            <AppText variant="subhead" color={colors.muted}>
              {offlineState.completedTiles} tiles cached (
              {Math.max(
                0.1,
                offlineState.completedBytes / (1024 * 1024),
              ).toFixed(1)}{" "}
              MB). You can pan and view places here without internet.
            </AppText>
            <Button
              title="Remove offline map"
              variant="danger"
              icon="delete-outline"
              onPress={async () => {
                await remove();
                setOfflineSheetOpen(false);
              }}
            />
          </>
        ) : offlineState.downloading ? (
          <>
            <AppText variant="body">
              Downloading tiles for {trip.name}... {offlineState.progressPct}%
            </AppText>
            <AppText variant="subhead" color={colors.muted}>
              {offlineState.completedTiles} tiles downloaded so far.
            </AppText>
            <Button
              title="Cancel download"
              variant="outline"
              onPress={async () => {
                await remove();
                setOfflineSheetOpen(false);
              }}
            />
          </>
        ) : offlineArea.ok ? (
          <>
            <AppText variant="body" color={colors.muted}>
              Save the map tiles covering all placed stops in {trip.name} (~
              {offlineArea.estimatedTiles} tiles, zoom {offlineArea.minZoom}–
              {offlineArea.maxZoom}, within the 3,000-tile limit) so you can
              view the map without internet.
            </AppText>
            {offlineState.error ? (
              <AppText variant="caption" color={colors.danger}>
                {offlineState.error}
              </AppText>
            ) : null}
            <Button
              title="Download offline map"
              icon="download-for-offline"
              onPress={() => {
                void download(
                  offlineArea.bounds,
                  offlineArea.minZoom,
                  offlineArea.maxZoom,
                );
              }}
            />
          </>
        ) : (
          <AppText variant="body" color={colors.muted}>
            {offlineArea.reason}
          </AppText>
        )}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.page,
  },
  mapWrap: {
    flex: 1,
    overflow: "hidden", // pins must not cover the day chips
  },
  topOverlay: {
    position: "absolute",
    top: spacing.sm,
    left: spacing.base,
    right: 56,
    alignItems: "flex-start",
    gap: spacing.xs,
  },
  pill: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    boxShadow: shadows.card,
  },
  pillGood: {
    borderColor: colors.good,
    backgroundColor: colors.goodSoft,
  },
  pillPressed: {
    opacity: 0.85,
  },
  pillWarn: {
    borderColor: colors.danger,
    backgroundColor: colors.dangerSoft,
  },
  pillText: {
    fontFamily: fonts.semiBold,
  },
  bottomCardWrap: {
    position: "absolute",
    left: spacing.base,
    right: spacing.base,
  },
  bottomCard: {
    gap: spacing.sm,
    boxShadow: shadows.raised,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  pinBadge: {
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: colors.marigold,
    alignItems: "center",
    justifyContent: "center",
  },
  pinBadgeText: {
    color: colors.ink,
    fontFamily: fonts.bold,
    fontSize: sizes.xs,
  },
  cardTitleWrap: {
    flex: 1,
    gap: 2,
  },
});
