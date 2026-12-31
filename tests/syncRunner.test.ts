import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";
import { tripIdOf, type Kind, type Rows } from "../src/core/rows";
import { Store, type Db, type ServerRow } from "../src/data/store";
import { syncAll, type Remote, type Sent } from "../src/data/sync";
import { SyncRunner } from "../src/features/sync/SyncRunner";

const UID_1 = "00000000-0000-4000-8000-000000000001";
const TRIP_1 = "00000000-0000-4000-8000-000000000011";
const PERSON_2 = "00000000-0000-4000-8000-000000000022";

function memoryDb(): Db {
  const raw = new DatabaseSync(":memory:");
  return {
    all(sql, ...params) {
      return raw.prepare(sql).all(...params) as Record<string, unknown>[];
    },
    run(sql, ...params) {
      raw.prepare(sql).run(...params);
    },
    transaction(work) {
      raw.exec("begin");
      try {
        work();
        raw.exec("commit");
      } catch (err) {
        raw.exec("rollback");
        throw err;
      }
    },
  };
}

function makeTrip(id: string, name: string): Rows["trips"] {
  return {
    id,
    owner_id: UID_1,
    name,
    destination: "Goa",
    start_date: "2026-06-01",
    end_date: "2026-06-03",
    currency: "INR",
    deleted_at: null,
  };
}

function makePerson(id: string, tripId: string, name: string): Rows["people"] {
  return {
    id,
    trip_id: tripId,
    name,
    user_id: null,
    deleted_at: null,
  };
}

function makeFakeRemote() {
  let failNetwork: string | null = null;
  let rejectCode: string | null = null;
  let rev = 1;
  const rows = new Map<string, ServerRow & { kind: Kind }>();
  const tripClocks = new Map<string, number>();
  const pushCalls: string[] = [];

  const recordTripRev = (tripId: string, nextRev: number) => {
    tripClocks.set(tripId, Math.max(tripClocks.get(tripId) ?? 0, nextRev));
  };

  const remote: Remote = {
    async insert<K extends Kind>(kind: K, row: Rows[K]): Promise<Sent<K>> {
      pushCalls.push(`${kind}:${row.id}`);
      if (failNetwork) throw new Error(failNetwork);
      if (rejectCode) return { type: "refused", reason: rejectCode };
      const key = `${kind}:${row.id}`;
      if (rows.has(key)) return { type: "stale" };
      rev += 1;
      const saved: ServerRow<K> = { data: row, rev };
      rows.set(key, { kind, data: row, rev });
      recordTripRev(tripIdOf(row), rev);
      return { type: "ok", row: saved };
    },
    async update<K extends Kind>(
      kind: K,
      row: Rows[K],
      expectedRev: number,
    ): Promise<Sent<K>> {
      pushCalls.push(`${kind}:${row.id}`);
      if (failNetwork) throw new Error(failNetwork);
      if (rejectCode) return { type: "refused", reason: rejectCode };
      const key = `${kind}:${row.id}`;
      const existing = rows.get(key);
      if (!existing || existing.rev !== expectedRev) return { type: "stale" };
      rev += 1;
      const saved: ServerRow<K> = { data: row, rev };
      rows.set(key, { kind, data: row, rev });
      recordTripRev(tripIdOf(row), rev);
      return { type: "ok", row: saved };
    },
    async get<K extends Kind>(kind: K, id: string): Promise<ServerRow<K> | null> {
      if (failNetwork) throw new Error(failNetwork);
      const item = rows.get(`${kind}:${id}`);
      return item ? ({ data: item.data, rev: item.rev } as ServerRow<K>) : null;
    },
    async clocks() {
      if (failNetwork) throw new Error(failNetwork);
      return [...tripClocks.entries()].map(([trip_id, r]) => ({
        trip_id,
        rev: r,
      }));
    },
    async changes<K extends Kind>(
      kind: K,
      tripId: string,
      after: number,
      upTo: number,
    ): Promise<ServerRow<K>[]> {
      if (failNetwork) throw new Error(failNetwork);
      const list: ServerRow<K>[] = [];
      for (const item of rows.values()) {
        if (
          item.kind === kind &&
          tripIdOf(item.data) === tripId &&
          item.rev > after &&
          item.rev <= upTo
        ) {
          list.push({ data: item.data, rev: item.rev } as ServerRow<K>);
        }
      }
      return list;
    },
  };

  return {
    remote,
    pushCalls,
    setNetworkError(msg: string | null) {
      failNetwork = msg;
    },
    setRejectError(code: string | null) {
      rejectCode = code;
    },
    seed<K extends Kind>(kind: K, data: Rows[K]) {
      rev += 1;
      rows.set(`${kind}:${data.id}`, { kind, data, rev });
      recordTripRev(tripIdOf(data), rev);
      return rev;
    },
  };
}

describe("SyncRunner and Store failed/discard", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("debounces local edits for 1.5s and coalesces rapid writes", async () => {
    vi.useFakeTimers();
    const store = new Store(memoryDb());
    const fake = makeFakeRemote();
    const runner = new SyncRunner({
      store,
      runSync: () => syncAll(store, fake.remote),
    });
    runner.start();

    store.batch(() => store.save("trips", makeTrip(TRIP_1, "Draft 1")));
    await vi.advanceTimersByTimeAsync(1000);
    expect(fake.pushCalls).toHaveLength(0);

    store.batch(() => store.save("trips", makeTrip(TRIP_1, "Goa")));
    await vi.advanceTimersByTimeAsync(1000);
    expect(fake.pushCalls).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(500);
    expect(fake.pushCalls).toEqual([`trips:${TRIP_1}`]);
    expect(store.waiting()).toHaveLength(0);
    expect(runner.getState().lastSyncedAt).not.toBeNull();
    runner.dispose();
  });

  it("never overlaps two active sync runs and coalesces mid-run triggers", async () => {
    let active = 0;
    let maxActive = 0;
    let releaseFirst!: () => void;
    let runCount = 0;

    const store = new Store(memoryDb());
    const runner = new SyncRunner({
      store,
      runSync: async () => {
        runCount += 1;
        active += 1;
        maxActive = Math.max(maxActive, active);
        if (runCount === 1) {
          await new Promise<void>((resolve) => {
            releaseFirst = resolve;
          });
        }
        active -= 1;
      },
    });

    const first = runner.triggerNow();
    const second = runner.triggerNow();
    const third = runner.triggerNow();
    expect(maxActive).toBe(1);

    releaseFirst();
    await Promise.all([first, second, third]);
    expect(maxActive).toBe(1);
    expect(runCount).toBe(2);
    runner.dispose();
  });

  it("backs off 5s -> 15s -> 1m -> 5m on network failure, keeping local edits", async () => {
    vi.useFakeTimers();
    const store = new Store(memoryDb());
    const fake = makeFakeRemote();
    fake.setNetworkError("network request failed");

    const runner = new SyncRunner({
      store,
      runSync: () => syncAll(store, fake.remote),
    });
    store.batch(() => store.save("trips", makeTrip(TRIP_1, "Goa")));

    await runner.triggerNow();
    expect(runner.getState().consecutiveFailures).toBe(1);
    expect(store.waiting()).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(4999);
    expect(runner.getState().consecutiveFailures).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(runner.getState().consecutiveFailures).toBe(2);

    await vi.advanceTimersByTimeAsync(15_000);
    expect(runner.getState().consecutiveFailures).toBe(3);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(runner.getState().consecutiveFailures).toBe(4);

    await vi.advanceTimersByTimeAsync(300_000);
    expect(runner.getState().consecutiveFailures).toBe(5);

    fake.setNetworkError(null);
    await runner.triggerNow(true);
    expect(runner.getState().consecutiveFailures).toBe(0);
    expect(runner.getState().lastError).toBeNull();
    expect(store.waiting()).toHaveLength(0);
    runner.dispose();
  });

  it("surfaces server refusals in Store.failedRows and reverts via Store.discard", async () => {
    const store = new Store(memoryDb());
    const fake = makeFakeRemote();
    const trip = makeTrip(TRIP_1, "Goa");
    const mira = makePerson(PERSON_2, TRIP_1, "Mira");
    fake.seed("trips", trip);
    fake.seed("people", mira);
    await syncAll(store, fake.remote);

    store.batch(() =>
      store.save("people", { ...mira, deleted_at: "2026-06-01T10:00:00Z" }),
    );
    fake.setRejectError("person_in_use");
    await syncAll(store, fake.remote);

    const failed = store.failedRows();
    expect(failed).toHaveLength(1);
    expect(failed[0].kind).toBe("people");
    expect(failed[0].entry.error).toBe("person_in_use");
    expect(store.list("people", TRIP_1)).toHaveLength(0);

    store.batch(() => store.discard("people", PERSON_2));
    expect(store.failedRows()).toHaveLength(0);
    expect(store.failed()).toBe(0);
    expect(store.list("people", TRIP_1).map((p) => p.name)).toEqual(["Mira"]);
  });

  it("discarding a trip the server never had also removes what is inside it", () => {
    const store = new Store(memoryDb());
    store.batch(() => {
      store.save("trips", makeTrip(TRIP_1, "Goa"));
      store.save("people", makePerson(PERSON_2, TRIP_1, "Mira"));
    });
    store.batch(() => store.discard("trips", TRIP_1));
    expect(store.list("people", TRIP_1)).toEqual([]);
    expect(store.waiting()).toEqual([]);
  });
});
