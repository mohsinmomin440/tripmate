import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  where,
  type Firestore,
  type Timestamp,
  type Transaction,
} from "@react-native-firebase/firestore";
import { schemas, tripIdOf, type Kind, type Rows } from "../core/rows";
import type { ServerRow } from "./store";
import type { Remote, Sent } from "./sync";

const PAGE = 500;
const TRIES = 6;
export const MAX_SPLIT = 30; // the rules cannot add up more shares

/** clocks/{trip}: who may open the trip, and the number of its last change. */
export type Clock = {
  owner: string;
  members: string[];
  people: Record<string, string | null>; // person id -> account, null: only a name
  rev: number;
  invite: { code: string; created_at: Timestamp } | null;
  last: string | null; // the person changed last, read by the rules
};

/** A change the server will never accept. The message is a code for core/syncMessages. */
export class Refused extends Error {}

export const clockRef = (db: Firestore, tripId: string) =>
  doc(db, "clocks", tripId);

export const rowRef = (
  db: Firestore,
  kind: Kind,
  tripId: string,
  id: string,
) =>
  kind === "trips"
    ? doc(db, "trips", tripId)
    : doc(db, "trips", tripId, kind, id);

const parse = <K extends Kind>(kind: K, row: unknown): ServerRow<K> => ({
  data: schemas[kind].parse(row) as Rows[K], // Zod drops `rev` from the data
  rev: Number((row as { rev: unknown }).rev),
});

/** Codes look like "permission-denied", with "firestore/" in front on the phone. */
export const isDenied = (error: unknown): boolean =>
  String((error as { code?: unknown } | null)?.code).endsWith(
    "permission-denied",
  );

export async function orNullIfDenied<T>(work: Promise<T>): Promise<T | null> {
  try {
    return await work;
  } catch (error) {
    if (isDenied(error)) return null;
    throw error;
  }
}

const readClock = async (tx: Transaction, db: Firestore, tripId: string) => {
  const found = await orNullIfDenied(tx.get(clockRef(db, tripId)));
  return found?.exists() ? (found.data() as Clock) : null;
};

/**
 * How the clock changes when a person row is written. The rules allow exactly
 * these changes; the codes only give the user a better message.
 */
export function clockForPerson(
  clock: Clock,
  row: Rows["people"],
  old: Rows["people"] | null,
  uid: string,
): Partial<Clock> {
  const before = clock.people[row.id]; // undefined: not in the trip
  const after = row.deleted_at ? undefined : row.user_id;
  const rev = clock.rev + 1;
  if (before === after) return { rev };

  const people = { ...clock.people };
  if (after === undefined) delete people[row.id];
  else people[row.id] = after;
  let members = clock.members;

  if (after && after !== before) {
    const isUndo = before === undefined && old?.user_id === after;
    if (before) throw new Refused("owner_only");
    if (after !== uid && !(isUndo && clock.owner === uid)) {
      throw new Refused("not_your_account");
    }
    if (Object.values(clock.people).includes(after)) {
      throw new Refused("name_taken");
    }
    if (!members.includes(after)) members = [...members, after];
  } else if (before) {
    if (before === clock.owner) throw new Refused("owner_stays");
    if (before !== uid && clock.owner !== uid) throw new Refused("owner_only");
    members = members.filter((member) => member !== before);
  }
  return {
    rev,
    people,
    members,
    last: row.id,
    invite: after === undefined ? null : clock.invite,
  };
}

function checkExpense(clock: Clock, row: Rows["expenses"]): void {
  if (row.deleted_at) return;
  const shares = Object.entries(row.split);
  if (shares.length > MAX_SPLIT) throw new Refused("too_many_people");
  if (shares.reduce((sum, [, share]) => sum + share, 0) !== row.amount) {
    throw new Refused("bad_split");
  }
  for (const id of [row.paid_by, ...shares.map(([id]) => id)]) {
    if (!(id in clock.people)) throw new Refused("unknown_person");
  }
}

export function firestoreRemote(db: Firestore, uid: string): Remote {
  /** Rev of the clock when nobody used this person, null when it does not matter. */
  async function revWhenUnused(row: Rows["people"]): Promise<number | null> {
    if (!row.deleted_at) return null;
    const clock = await orNullIfDenied(
      getDocFromServer(clockRef(db, row.trip_id)),
    );
    if (!clock?.exists()) return null;
    const { rev, people } = clock.data() as Clock;
    if (!(row.id in people)) return null;
    const expenses = await getDocsFromServer(
      query(
        collection(db, "trips", row.trip_id, "expenses"),
        where("deleted_at", "==", null),
      ),
    );
    const isUsed = expenses.docs.some((found) => {
      const { data } = parse("expenses", found.data());
      return data.paid_by === row.id || row.id in data.split;
    });
    if (isUsed) throw new Refused("person_in_use");
    return rev;
  }

  /** expected null: a new row. Otherwise only when the server still has this rev. */
  async function write<K extends Kind>(
    kind: K,
    row: Rows[K],
    expected: number | null,
  ): Promise<Sent<K>> {
    const tripId = tripIdOf(row);
    for (let attempt = 1; ; attempt += 1) {
      let seenRev: number | null = null;
      try {
        const unusedAt =
          kind === "people" ? await revWhenUnused(row as Rows["people"]) : null;
        return await runTransaction(db, async (tx): Promise<Sent<K>> => {
          const clock = await readClock(tx, db, tripId);
          seenRev = clock?.rev ?? null;
          const ref = rowRef(db, kind, tripId, row.id);

          if (!clock) {
            if (expected !== null) return { type: "stale" };
            if (kind !== "trips") throw new Refused("trip_missing");
            if ((row as Rows["trips"]).owner_id !== uid) {
              throw new Refused("owner_only");
            }
            tx.set(clockRef(db, tripId), {
              owner: uid,
              members: [uid],
              people: {},
              rev: 1,
              invite: null,
              last: null,
            });
            tx.set(ref, { ...row, rev: 1 });
            return { type: "ok", row: { data: row, rev: 1 } };
          }

          const found = await tx.get(ref);
          const old = found.exists() ? parse(kind, found.data()) : null;
          if ((old?.rev ?? null) !== expected) return { type: "stale" };
          if (unusedAt !== null && unusedAt !== clock.rev) {
            throw new Error("The trip changed. Trying again.");
          }

          const rev = clock.rev + 1;
          let next: Partial<Clock> = { rev };
          if (kind === "trips" && clock.owner !== uid) {
            throw new Refused("owner_only");
          }
          if (kind === "people") {
            next = clockForPerson(
              clock,
              row as Rows["people"],
              old?.data as Rows["people"] | null,
              uid,
            );
          }
          if (kind === "expenses") checkExpense(clock, row as Rows["expenses"]);
          tx.update(clockRef(db, tripId), next);
          tx.set(ref, { ...row, rev });
          return { type: "ok", row: { data: row, rev } };
        });
      } catch (error) {
        if (error instanceof Refused) {
          return { type: "refused", reason: error.message };
        }
        if (!isDenied(error)) throw error;
        // Someone else's change can arrive between our read and our write, and
        // the rules then refuse a number that is taken. Only a refusal with an
        // unchanged clock is final.
        const now = await orNullIfDenied(
          getDocFromServer(clockRef(db, tripId)),
        );
        const rev = now?.exists() ? (now.data() as Clock).rev : null;
        if (rev === seenRev) return { type: "refused", reason: "not_allowed" };
        if (attempt === TRIES) throw error;
        await new Promise((done) =>
          setTimeout(done, Math.random() * 150 * attempt),
        );
      }
    }
  }

  return {
    insert: (kind, row) => write(kind, row, null),
    update: (kind, row, rev) => write(kind, row, rev),
    async get<K extends Kind>(kind: K, id: string, tripId: string) {
      const found = await orNullIfDenied(
        getDocFromServer(rowRef(db, kind, tripId, id)),
      );
      return found?.exists() ? parse(kind, found.data()) : null;
    },
    async clocks() {
      const found = await getDocsFromServer(myClocks(db, uid));
      return found.docs.map((clock) => ({
        trip_id: clock.id,
        rev: Number(clock.data().rev),
      }));
    },
    async changes<K extends Kind>(
      kind: K,
      tripId: string,
      after: number,
      upTo: number,
    ) {
      if (kind === "trips") {
        const found = await getDocFromServer(doc(db, "trips", tripId));
        const row = found.exists() ? parse(kind, found.data()) : null;
        return row && row.rev > after && row.rev <= upTo ? [row] : [];
      }
      const rows: ServerRow<K>[] = [];
      for (let from = after; ;) {
        const found = await getDocsFromServer(
          query(
            collection(db, "trips", tripId, kind),
            where("rev", ">", from),
            where("rev", "<=", upTo),
            orderBy("rev"),
            limit(PAGE),
          ),
        );
        const page = found.docs.map((row) => parse(kind, row.data()));
        rows.push(...page);
        if (page.length < PAGE) return rows;
        from = page[page.length - 1].rev;
      }
    },
  };
}

const myClocks = (db: Firestore, uid: string) =>
  query(collection(db, "clocks"), where("members", "array-contains", uid));

/** Calls back when any trip of this user changed. Its content is never used as data. */
export function watchTrips(
  db: Firestore,
  uid: string,
  onChange: () => void,
): () => void {
  return onSnapshot(myClocks(db, uid), onChange, () => {
    // Signed out or offline too long. The next time the app opens it starts again.
  });
}
