import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { EmptyState, ScreenHeader } from "../../../components";
import { useOptionalStore, useRows } from "../../../features/session";
import { TripContextProvider } from "../../../features/trips/TripContext";
import { colors } from "../../../theme";

export default function TripLayout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const store = useOptionalStore();
  const trips = useRows("trips");

  if (!store) {
    return <Redirect href="/" />;
  }

  const trip = trips.find((item) => item.id === id);

  if (!trip) {
    return (
      <View style={styles.root}>
        <ScreenHeader title="Trip" onBack={() => router.replace("/")} />
        <View style={styles.center}>
          <EmptyState
            icon="luggage"
            title="Trip not found"
            message="This trip may have been deleted or removed."
            actionLabel="Back to trips"
            onAction={() => router.replace("/")}
          />
        </View>
      </View>
    );
  }

  return (
    <TripContextProvider trip={trip}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.page },
        }}
      />
    </TripContextProvider>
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
