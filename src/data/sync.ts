import { KINDS, tripIdOf, type Kind, type Rows } from "../core/rows";
import type { ServerRow, Store } from "./store";

export type Sent<K extends Kind> =
  | { type: "ok"; row: ServerRow<K> }
  | { type: "stale" } // someone else changed it first, or it already exists
  | { type: "refused"; reason: string }; // the server will never accept it

/** Implemented by firestoreRemote in the app and in memory in tests. Throws when offline. */
export interface Remote {
  insert<K extends Kind>(kind: K, row: Rows[K]): Promise<Sent<K>>;
  update<K extends Kind>(kind: K, row: Rows[K], rev: number): Promise<Sent<K>>;
  get<K extends Kind>(
    kind: K,
    id: string,
    tripId: string,
  ): Promise<ServerRow<K> | null>;
  /** Trips this user can open, each with its newest rev. */
  clocks(): Promise<{ trip_id: string; rev: number }[]>;
  /** Rows of a trip with after < rev <= upTo, every page. */
  changes<K extends Kind>(
    kind: K,
    tripId: string,
    after: number,
    upTo: number,
  ): Promise<ServerRow<K>[]>;
}

export async function syncAll(store: Store, remote: Remote): Promise<void> {
  await push(store, remote);
  await pull(store, remote);
  await push(store, remote); // what a merge left waiting
}

async function push(store: Store, remote: Remote): Promise<void> {
  for (const { kind, id } of store.waiting())
    await pushRow(store, remote, kind, id);
}

async function pushRow<K extends Kind>(
  store: Store,
  remote: Remote,
  kind: K,
  id: string,
): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const entry = store.get(kind, id);
    if (!entry || (entry.rev > 0 && !entry.base)) return;
    const result =
      entry.rev === 0
        ? await remote.insert(kind, entry.data)
        : await remote.update(kind, entry.data, entry.rev);

    if (result.type === "ok") {
      return store.batch(() => store.confirm(kind, entry.data, result.row));
    }
    if (result.type === "refused") {
      return store.batch(() => store.reject(kind, id, result.reason));
    }
    const server = await remote.get(kind, id, tripIdOf(entry.data));
    if (!server) return; // No access any more. pull() removes the trip.
    if (entry.rev === 0) {
      // Our insert arrived but the answer was lost. Start from the server's copy.
      store.batch(() => store.confirm(kind, server.data, server));
    } else {
      store.batch(() => store.receive(kind, server));
    }
  }
}

async function pull(store: Store, remote: Remote): Promise<void> {
  const clocks = await remote.clocks();
  const open = new Set(clocks.map((clock) => clock.trip_id));
  for (const trip of store.list("trips")) {
    // Synced before, not visible now: deleted, or this user was removed.
    if (!open.has(trip.id) && (store.get("trips", trip.id)?.rev ?? 0) > 0) {
      store.batch(() => store.dropTrip(trip.id));
    }
  }
  for (const { trip_id, rev } of clocks) {
    const after = store.cursor(trip_id);
    if (after >= rev) continue;
    const pages = await Promise.all(
      KINDS.map(async (kind) => ({
        kind,
        rows: await remote.changes(kind, trip_id, after, rev),
      })),
    );
    store.batch(() => {
      for (const { kind, rows } of pages) {
        for (const row of rows)
          if (tripIdOf(row.data) === trip_id) store.receive(kind, row);
      }
      store.setCursor(trip_id, rev);
    });
  }
}
