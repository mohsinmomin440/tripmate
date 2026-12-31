import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  runTransaction,
  serverTimestamp,
  setDoc,
  type Firestore,
} from "@react-native-firebase/firestore";
import { invitePreviewSchema, type InvitePreview } from "../core/invites";
import { schemas } from "../core/rows";
import {
  clockForPerson,
  clockRef,
  isDenied,
  orNullIfDenied,
  Refused,
  rowRef,
  type Clock,
} from "./firestoreRemote";

const LETTERS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // 32, so `% 32` is fair

export const inviteCodeFrom = (random: Uint8Array): string =>
  Array.from(random.slice(0, 10), (byte) => LETTERS[byte % 32]).join("");

/** Owner only. The new code works for 7 days and the old one stops. */
export async function createInvite(
  db: Firestore,
  uid: string,
  tripId: string,
  code: string,
): Promise<string> {
  await runTransaction(db, async (tx) => {
    const found = await tx.get(clockRef(db, tripId));
    const clock = found.exists() ? (found.data() as Clock) : null;
    if (clock?.owner !== uid) throw new Refused("owner_only");
    if (clock.invite) tx.delete(doc(db, "invites", clock.invite.code));
    tx.set(doc(db, "invites", code), { trip_id: tripId });
    tx.update(clockRef(db, tripId), {
      invite: { code, created_at: serverTimestamp() },
    });
  });
  return code;
}

/** Hands in the code, which lets this user read the trip's name and people. */
async function openInvite(db: Firestore, uid: string, code: string) {
  const invite = await getDocFromServer(doc(db, "invites", code));
  if (!invite.exists()) return null;
  await setDoc(doc(db, "passes", uid), { code });
  const tripId = String(invite.data()?.trip_id);
  const clock = await orNullIfDenied(getDocFromServer(clockRef(db, tripId)));
  return clock?.exists() ? { tripId, clock: clock.data() as Clock } : null;
}

/** Null when the code is wrong, replaced or older than 7 days. */
export async function previewInvite(
  db: Firestore,
  uid: string,
  code: string,
): Promise<InvitePreview | null> {
  const open = await openInvite(db, uid, code);
  // A member can still read the clock with an old code, so compare it.
  if (open?.clock.invite?.code !== code) return null;
  const [trip, people] = await Promise.all([
    orNullIfDenied(getDocFromServer(doc(db, "trips", open.tripId))),
    orNullIfDenied(
      getDocsFromServer(collection(db, "trips", open.tripId, "people")),
    ),
  ]);
  if (!trip?.exists() || !people || trip.data()?.deleted_at) return null;
  return invitePreviewSchema.parse({
    ...trip.data(),
    trip_id: open.tripId,
    joined: open.clock.members.includes(uid),
    free_people: people.docs
      .map((person) => schemas.people.parse(person.data()))
      .filter((person) => !person.deleted_at && !person.user_id)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(({ id, name }) => ({ id, name })),
  });
}

/** Takes over a name already in the trip, or adds a new person. */
export async function joinTrip(
  db: Firestore,
  uid: string,
  code: string,
  choice: { personId: string } | { newId: string; newName: string },
): Promise<string> {
  const open = await openInvite(db, uid, code);
  if (!open) throw new Refused("invite_invalid");
  const { tripId } = open;
  try {
    await runTransaction(db, async (tx) => {
      const found = await tx.get(clockRef(db, tripId));
      if (!found.exists()) throw new Refused("invite_invalid");
      const clock = found.data() as Clock;
      if (clock.members.includes(uid)) return;
      const rev = clock.rev + 1;

      if ("personId" in choice) {
        const ref = rowRef(db, "people", tripId, choice.personId);
        const row = await tx.get(ref);
        const old = row.exists() ? schemas.people.parse(row.data()) : null;
        if (!old || old.deleted_at || old.user_id) {
          throw new Refused("name_taken");
        }
        const next = { ...old, user_id: uid };
        tx.update(clockRef(db, tripId), clockForPerson(clock, next, old, uid));
        tx.update(ref, { user_id: uid, rev });
      } else {
        const next = schemas.people.parse({
          id: choice.newId,
          trip_id: tripId,
          name: choice.newName,
          user_id: uid,
          deleted_at: null,
        });
        tx.update(clockRef(db, tripId), clockForPerson(clock, next, null, uid));
        tx.set(rowRef(db, "people", tripId, next.id), { ...next, rev });
      }
    });
  } catch (error) {
    // The code was replaced, or it expired, while this screen was open.
    if (isDenied(error)) throw new Refused("invite_invalid");
    throw error;
  }
  return tripId;
}
