import type { Store } from "./store";

/**
 * Moves guest trips into the account that just signed in. Ids stay the same,
 * so running it again after a crash cannot create copies.
 */
export function importGuestTrips(
  guest: Store,
  account: Store,
  userId: string,
): number {
  const trips = guest.list("trips");
  for (const trip of trips) {
    const me = guest.getMeta(`me:${trip.id}`);
    account.batch(() => {
      account.save("trips", { ...trip, owner_id: userId });
      for (const person of guest.list("people", trip.id)) {
        account.save(
          "people",
          person.id === me ? { ...person, user_id: userId } : person,
        );
      }
      for (const stop of guest.list("stops", trip.id))
        account.save("stops", stop);
      for (const expense of guest.list("expenses", trip.id))
        account.save("expenses", expense);
    });
    guest.batch(() => guest.dropTrip(trip.id));
  }
  return trips.length;
}
