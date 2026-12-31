import { useSession } from "../features/session";
import { EntryScreen } from "../features/trips/EntryScreen";
import { TripsListScreen } from "../features/trips/TripsListScreen";

export default function IndexScreen() {
  const { store } = useSession();
  return store ? <TripsListScreen /> : <EntryScreen />;
}
