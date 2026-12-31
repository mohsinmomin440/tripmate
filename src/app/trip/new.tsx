import { Redirect } from "expo-router";
import { useOptionalStore } from "../../features/session";
import { TripForm } from "../../features/trips/TripForm";

export default function NewTripScreen() {
  const store = useOptionalStore();
  if (!store) return <Redirect href="/" />;
  return <TripForm />;
}
