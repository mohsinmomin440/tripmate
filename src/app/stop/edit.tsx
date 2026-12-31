import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { EmptyState, ScreenHeader } from "../../components";
import { dayCount } from "../../core/plan";
import { StopForm } from "../../features/plan/StopForm";
import { useOptionalStore, useRows } from "../../features/session";
import { colors } from "../../theme";

function parseInitialDay(
  rawDay: string | undefined,
  maxDays: number,
): number | null {
  if (!rawDay || rawDay === "ideas") return rawDay === "ideas" ? null : 1;
  const parsed = Number(rawDay);
  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= maxDays) {
    return parsed;
  }
  return 1;
}

function parseCoord(raw: string | undefined): number | null {
  if (!raw) return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

export default function EditStopScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    tripId?: string;
    stopId?: string;
    day?: string;
    lat?: string;
    lng?: string;
    name?: string;
  }>();
  const store = useOptionalStore();
  const trips = useRows("trips");
  const stops = useRows("stops", params.tripId);

  if (!store) return <Redirect href="/" />;

  const trip = trips.find((t) => t.id === params.tripId);
  if (!trip) {
    return (
      <View style={styles.root}>
        <ScreenHeader title="Stop" onBack={() => router.replace("/")} />
        <View style={styles.center}>
          <EmptyState
            icon="place"
            title="Trip not found"
            actionLabel="Back to trips"
            onAction={() => router.replace("/")}
          />
        </View>
      </View>
    );
  }

  const stop = params.stopId
    ? stops.find((s) => s.id === params.stopId)
    : undefined;

  if (params.stopId && !stop) {
    return (
      <View style={styles.root}>
        <ScreenHeader title="Stop" onBack={() => router.back()} />
        <View style={styles.center}>
          <EmptyState
            icon="place"
            title="Stop not found"
            actionLabel="Go back"
            onAction={() => router.back()}
          />
        </View>
      </View>
    );
  }

  const maxDays = dayCount(trip.start_date, trip.end_date);
  return (
    <StopForm
      trip={trip}
      stop={stop}
      initialDay={parseInitialDay(params.day, maxDays)}
      initialLat={parseCoord(params.lat)}
      initialLng={parseCoord(params.lng)}
      initialName={params.name ?? ""}
    />
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.page,
  },
  center: {
    flex: 1,
    justifyContent: "center",
  },
});
