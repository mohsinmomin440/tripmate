import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { ErrorState, ScreenHeader } from "../../../components";
import { useTripContext } from "../../../features/trips/TripContext";
import { TripForm } from "../../../features/trips/TripForm";
import { colors } from "../../../theme";

export default function EditTripScreen() {
  const router = useRouter();
  const { trip, isOwner } = useTripContext();

  if (!isOwner) {
    return (
      <View style={styles.root}>
        <ScreenHeader title="Edit trip" onBack={() => router.back()} />
        <View style={styles.center}>
          <ErrorState
            title="Owner only"
            message="Only the person who created this trip can edit or delete it."
            retryLabel="Go back"
            onRetry={() => router.back()}
          />
        </View>
      </View>
    );
  }

  return <TripForm trip={trip} />;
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
