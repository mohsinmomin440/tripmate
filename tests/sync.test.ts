import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { KINDS, tripIdOf, type Kind, type Rows } from "../src/core/rows";
import { Store, type Db, type ServerRow } from "../src/data/store";
import { importGuestTrips } from "../src/data/importGuest";
import { syncAll, type Remote, type Sent } from "../src/data/sync";

function memoryDb(): Db {
  const db = new DatabaseSync(":memory:");
  return {
    all: (sql, ...p) => db.prepare(sql).all(...p) as Record<string, unknown>[],
    run: (sql, ...p) => void db.prepare(sql).run(...p),
    transaction(work) {
      db.exec("begin");
      try {
        work();
        db.exec("commit");
      } catch (e) {
        db.exec("rollback");
        throw e;
      }
    },
  };
}
class Server implements Remote {
  rows = new Map<string, ServerRow>();
  clock = new Map<string, number>();
  loseAnswer = false;
  hidden = false;
  offline = false;
  refuse: string | null = null;
  beforeAnswer?: () => void;
  put(kind: Kind, data: Rows[Kind]) {
    const t = tripIdOf(data);
    const rev = (this.clock.get(t) ?? 0) + 1;
    this.clock.set(t, rev);
    const row = { data: structuredClone(data), rev };
    this.rows.set(kind + data.id, row);
    return row;
  }
  answer<K extends Kind>(row: ServerRow): Sent<K> {
    this.beforeAnswer?.();
    this.beforeAnswer = undefined;
    if (this.loseAnswer) {
      this.loseAnswer = false;
      throw new Error("network");
    }
    return { type: "ok", row: structuredClone(row) as ServerRow<K> };
  }
  check() {
    if (this.offline) throw new Error("network");
  }
  async insert<K extends Kind>(kind: K, row: Rows[K]): Promise<Sent<K>> {
    this.check();
    if (this.refuse) return { type: "refused", reason: this.refuse };
    if (this.rows.has(kind + row.id)) return { type: "stale" };
    return this.answer(this.put(kind, row));
  }
  async update<K extends Kind>(
    kind: K,
    row: Rows[K],
    rev: number,
  ): Promise<Sent<K>> {
    this.check();
    if (this.rows.get(kind + row.id)?.rev !== rev) return { type: "stale" };
    return this.answer(this.put(kind, row));
  }
  async get<K extends Kind>(kind: K, id: string) {
    return (structuredClone(this.rows.get(kind + id)) as ServerRow<K>) ?? null;
  }
  async clocks() {
    this.check();
    return this.hidden
      ? []
      : [...this.clock].map(([trip_id, rev]) => ({ trip_id, rev }));
  }
  async changes<K extends Kind>(
    kind: K,
    trip: string,
    after: number,
    upTo: number,
  ) {
    return [...this.rows]
      .filter(
        ([k, r]) =>
          k.startsWith(kind) &&
          tripIdOf(r.data) === trip &&
          r.rev > after &&
          r.rev <= upTo,
      )
      .map(([, r]) => structuredClone(r) as ServerRow<K>);
  }
}
const T = "11111111-1111-4111-8111-111111111111",
  S = "22222222-2222-4222-8222-222222222222",
  A = "33333333-3333-4333-8333-333333333333",
  B = "44444444-4444-4444-8444-444444444444",
  E = "55555555-5555-4555-8555-555555555555";
const trip: Rows["trips"] = {
  id: T,
  owner_id: null,
  name: "Goa",
  destination: "Goa",
  start_date: "2027-01-10",
  end_date: "2027-01-12",
  currency: "INR",
  deleted_at: null,
};
const stop: Rows["stops"] = {
  id: S,
  trip_id: T,
  day: 1,
  position: 1,
  name: "Baga",
  note: "",
  start_time: null,
  lat: null,
  lng: null,
  deleted_at: null,
};
const exp: Rows["expenses"] = {
  id: E,
  trip_id: T,
  kind: "expense",
  title: "Food",
  amount: 100,
  paid_by: A,
  split: { [A]: 50, [B]: 50 },
  spent_on: "2027-01-10",
  deleted_at: null,
};

let server: Server, a: Store, b: Store;
const edit = <K extends Kind>(
  s: Store,
  k: K,
  id: string,
  change: Partial<Rows[K]>,
) => s.batch(() => s.save(k, { ...s.get(k, id)!.data, ...change }));
beforeEach(async () => {
  server = new Server();
  a = new Store(memoryDb());
  b = new Store(memoryDb());
  a.batch(() => {
    a.save("expenses", exp);
    a.save("stops", stop);
    a.save("trips", trip);
  });
  await syncAll(a, server);
  await syncAll(b, server);
});
describe("sync", () => {
  it("sends parents first and reaches the second phone", () => {
    expect([...server.rows.values()].map((r) => r.rev)).toEqual([1, 2, 3]);
    expect(server.rows.get("trips" + T)!.rev).toBe(1);
    expect(b.list("stops", T)).toEqual([stop]);
    expect(a.waiting()).toEqual([]);
  });
  it("merges edits of different fields", async () => {
    edit(a, "stops", S, { name: "Baga Beach" });
    edit(b, "stops", S, { note: "sunset" });
    await syncAll(a, server);
    await syncAll(b, server);
    await syncAll(a, server);
    for (const s of [a, b])
      expect(s.list("stops", T)[0]).toMatchObject({
        name: "Baga Beach",
        note: "sunset",
      });
  });
  it("never mixes the money of two edits", async () => {
    edit(a, "expenses", E, { amount: 200, split: { [A]: 100, [B]: 100 } });
    edit(b, "expenses", E, { split: { [A]: 100 }, title: "Lunch" });
    await syncAll(a, server);
    await syncAll(b, server);
    await syncAll(a, server);
    const e = a.list("expenses", T)[0];
    expect(e).toEqual(b.list("expenses", T)[0]);
    expect(Object.values(e.split).reduce((x, y) => x + y, 0)).toBe(e.amount);
    expect(e.title).toBe("Lunch");
  });
  it("a delete survives an edit elsewhere, and undo works", async () => {
    edit(a, "stops", S, { deleted_at: "2027-01-01T00:00:00Z" });
    edit(b, "stops", S, { note: "x" });
    await syncAll(a, server);
    await syncAll(b, server);
    expect(b.list("stops", T)).toEqual([]);
    edit(b, "stops", S, { deleted_at: null });
    await syncAll(b, server);
    await syncAll(a, server);
    expect(a.list("stops", T)).toHaveLength(1);
  });
  it("does not duplicate or lose an insert when the answer is lost", async () => {
    const s2 = { ...stop, id: B, name: "Fort" };
    a.batch(() => a.save("stops", s2));
    server.loseAnswer = true;
    await expect(syncAll(a, server)).rejects.toThrow();
    edit(a, "stops", B, { name: "Aguada" });
    await syncAll(a, server);
    await syncAll(b, server);
    expect(
      b
        .list("stops", T)
        .map((s) => s.name)
        .sort(),
    ).toEqual(["Aguada", "Baga"]);
    expect(a.waiting()).toEqual([]);
  });
  it("keeps typing that happens while a save is on its way", async () => {
    edit(a, "stops", S, { note: "one" });
    server.beforeAnswer = () => edit(a, "stops", S, { note: "one two" });
    await syncAll(a, server);
    await syncAll(b, server);
    expect(b.list("stops", T)[0].note).toBe("one two");
  });
  it("keeps going when offline, then sends", async () => {
    server.offline = true;
    edit(a, "stops", S, { note: "off" });
    await expect(syncAll(a, server)).rejects.toThrow();
    expect(a.list("stops", T)[0].note).toBe("off");
    server.offline = false;
    await syncAll(a, server);
    expect(a.waiting()).toEqual([]);
  });
  it("one refused row does not block others and can be fixed", async () => {
    a.batch(() => a.save("stops", { ...stop, id: B }));
    server.refuse = "limit";
    edit(a, "trips", T, { name: "Goa 2" });
    await syncAll(a, server);
    expect(a.failed()).toBe(1);
    expect((server.rows.get("trips" + T)!.data as Rows["trips"]).name).toBe(
      "Goa 2",
    );
    server.refuse = null;
    edit(a, "stops", B, { note: "again" });
    await syncAll(a, server);
    expect(a.failed()).toBe(0);
  });
  it("drops a trip that is no longer shared, keeps one never sent", async () => {
    const own = { ...trip, id: A };
    b.batch(() => b.save("trips", own));
    server.hidden = true;
    server.refuse = "x";
    await syncAll(b, server);
    expect(b.list("trips").map((t) => t.id)).toEqual([A]);
    expect(b.list("stops", T)).toEqual([]);
  });
  it("moves guest trips into the account once", async () => {
    const guest = new Store(memoryDb());
    const mine = new Store(memoryDb());
    const person = (id: string, name: string): Rows["people"] => ({
      id,
      trip_id: T,
      name,
      user_id: null,
      deleted_at: null,
    });
    guest.batch(() => {
      guest.save("trips", trip);
      guest.save("people", person(A, "Me"));
      guest.save("people", person(B, "Mira"));
      guest.save("expenses", exp);
      guest.setMeta(`me:${T}`, A);
    });
    expect(importGuestTrips(guest, mine, S)).toBe(1);
    expect(importGuestTrips(guest, mine, S)).toBe(0);
    expect(guest.list("trips")).toEqual([]);
    expect(mine.list("trips")[0].owner_id).toBe(S);
    expect(
      mine
        .list("people", T)
        .map((p) => p.user_id)
        .sort(),
    ).toEqual([S, null].sort());
    expect(mine.waiting()[0].kind).toBe("trips");
    expect(mine.waiting()).toHaveLength(4);
  });
  it("two phones agree after random edits", async () => {
    let n = 7;
    const rnd = (m: number) => (n = (n * 48271) % 2147483647) % m;
    for (let i = 0; i < 400; i++) {
      const s = rnd(2) ? a : b;
      const r = rnd(6);
      if (r === 0) edit(s, "stops", S, { note: `n${i}` });
      else if (r === 1)
        edit(s, "stops", S, { day: 1 + rnd(3), position: rnd(9) });
      else if (r === 2) {
        const x = 2 + rnd(500);
        edit(s, "expenses", E, { amount: x, split: { [A]: 1, [B]: x - 1 } });
      } else if (r === 3) edit(s, "expenses", E, { title: `t${i}` });
      else {
        if (rnd(4) === 0) server.loseAnswer = true;
        await syncAll(s, server).catch(() => {});
        server.loseAnswer = false;
      }
    }
    for (const s of [a, b, a, b]) await syncAll(s, server);
    for (const k of KINDS) expect(a.list(k)).toEqual(b.list(k));
    const e = a.list("expenses")[0];
    expect(Object.values(e.split).reduce((x, y) => x + y, 0)).toBe(e.amount);
  });
});
