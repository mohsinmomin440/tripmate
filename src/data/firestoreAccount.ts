import {
  collection,
  deleteDoc,
  doc,
  getDocsFromServer,
  query,
  runTransaction,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from "@react-native-firebase/firestore";
import { KINDS, schemas } from "../core/rows";
import {
  clockForPerson,
  clockRef,
  rowRef,
  type Clock,
} from "./firestoreRemote";

const BATCH = 400; // Firestore allows 500 writes in one

/**
 * Deletes this user's trips and unlinks them from other people's trips, where
 * the name and the expenses stay. Safe to run again when it was interrupted:
 * a trip's clock goes last, so an unfinished trip is found again.
 */
export async function deleteCloudData(
  db: Firestore,
  uid: string,
): Promise<void> {
  const mine = await getDocsFromServer(
    query(collection(db, "clocks"), where("members", "array-contains", uid)),
  );
  for (const found of mine.docs) {
    const clock = found.data() as Clock;
    if (clock.owner === uid) await deleteTrip(db, uid, found.id, clock);
    else await unlink(db, uid, found.id);
  }
  await deleteDoc(doc(db, "passes", uid));
}

async function deleteTrip(
  db: Firestore,
  uid: string,
  tripId: string,
  clock: Clock,
): Promise<void> {
  // Everyone else is out first, so nobody adds a row behind our back.
  await updateDoc(clockRef(db, tripId), {
    members: [uid],
    people: {},
    invite: null,
  });
  for (const kind of KINDS) {
    if (kind === "trips") continue;
    const rows = await getDocsFromServer(collection(db, "trips", tripId, kind));
    for (let from = 0; from < rows.docs.length; from += BATCH) {
      const batch = writeBatch(db);
      for (const row of rows.docs.slice(from, from + BATCH)) {
        batch.delete(row.ref);
      }
      await batch.commit();
    }
  }
  if (clock.invite) await deleteDoc(doc(db, "invites", clock.invite.code));
  const last = writeBatch(db);
  last.delete(doc(db, "trips", tripId));
  last.delete(clockRef(db, tripId));
  await last.commit();
}

async function unlink(
  db: Firestore,
  uid: string,
  tripId: string,
): Promise<void> {
  await runTransaction(db, async (tx) => {
    const found = await tx.get(clockRef(db, tripId));
    if (!found.exists()) return;
    const clock = found.data() as Clock;
    const personId = Object.keys(clock.people).find(
      (id) => clock.people[id] === uid,
    );
    if (!personId) return;
    const ref = rowRef(db, "people", tripId, personId);
    const old = schemas.people.parse((await tx.get(ref)).data());
    const next = { ...old, user_id: null };
    tx.update(clockRef(db, tripId), clockForPerson(clock, next, old, uid));
    tx.update(ref, { user_id: null, rev: clock.rev + 1 });
  });
}
