import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import type { Firestore } from "@react-native-firebase/firestore";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  setDoc,
  setLogLevel,
  Timestamp,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import type { Kind, Rows } from "../../src/core/rows";
import { deleteCloudData } from "../../src/data/firestoreAccount";
import {
  createInvite,
  inviteCodeFrom,
  joinTrip,
  previewInvite,
} from "../../src/data/firestoreInvites";
import { firestoreRemote, watchTrips } from "../../src/data/firestoreRemote";

const O = "ownerOwnerOwnerOwnerOwner001",
  M = "miraMiraMiraMiraMiraMira0002",
  X = "strangerStrangerStranger0003";
const T = "bbbbbbbb-0000-4000-8000-000000000001",
  PO = "cccccccc-0000-4000-8000-000000000001",
  PM = "cccccccc-0000-4000-8000-000000000002",
  S = "dddddddd-0000-4000-8000-000000000001",
  E = "eeeeeeee-0000-4000-8000-000000000001";
const GONE = "2027-01-11T10:00:00.000Z";

const trip: Rows["trips"] = {
  id: T,
  owner_id: O,
  name: "Goa",
  destination: "Goa",
  start_date: "2027-01-10",
  end_date: "2027-01-12",
  currency: "INR",
  deleted_at: null,
};
const person = (
  id: string,
  name: string,
  user_id: string | null = null,
): Rows["people"] => ({ id, trip_id: T, name, user_id, deleted_at: null });
const stop: Rows["stops"] = {
  id: S,
  trip_id: T,
  day: 1,
  position: 1.5,
  name: "Baga",
  note: "",
  start_time: "09:30",
  lat: 15.55,
  lng: 73.75,
  deleted_at: null,
};
const expense = (
  split: Record<string, number>,
  more: Partial<Rows["expenses"]> = {},
): Rows["expenses"] => ({
  id: E,
  trip_id: T,
  kind: "expense",
  title: "Food",
  amount: 100,
  paid_by: PO,
  split,
  spent_on: "2027-01-10",
  deleted_at: null,
  ...more,
});

let env: RulesTestEnvironment;
/** Straight to the database as this user, without the checks of our own code. */
const raw = (uid: string | null) =>
  (uid
    ? env.authenticatedContext(uid)
    : env.unauthenticatedContext()
  ).firestore();
const db = (uid: string) => raw(uid) as unknown as Firestore;
const remote = (uid: string) => firestoreRemote(db(uid), uid);
const refused = (reason: string) => ({ type: "refused", reason });

/** Writes a row the way the app does, but lets the test bend anything. */
async function forge(
  uid: string,
  path: string,
  row: object,
  clock: object = {},
) {
  const store = raw(uid);
  let rev = 0;
  await env.withSecurityRulesDisabled(async (admin) => {
    rev = (await getDoc(doc(admin.firestore(), "clocks", T))).data()?.rev;
  });
  const batch = writeBatch(store);
  batch.update(doc(store, "clocks", T), { rev: rev + 1, ...clock });
  batch.set(doc(store, path), { rev: rev + 1, ...row });
  return batch.commit();
}
const code = () => inviteCodeFrom(crypto.getRandomValues(new Uint8Array(10)));
const invite = () => createInvite(db(O), O, T, code());
const join = async (
  uid = M,
  choice: Parameters<typeof joinTrip>[3] = { personId: PM },
) => joinTrip(db(uid), uid, await invite(), choice);
const asNew = (name = "New") => ({ newId: randomUUID(), newName: name });

beforeAll(async () => {
  setLogLevel("silent");
  env = await initializeTestEnvironment({
    projectId: "demo-tripmate",
    firestore: {
      host: "127.0.0.1",
      port: 8080,
      rules: readFileSync("firebase/firestore.rules", "utf8"),
    },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  const owner = remote(O);
  const rows: [Kind, Rows[Kind]][] = [
    ["trips", trip],
    ["people", person(PO, "Owner", O)],
    ["people", person(PM, "Mira")],
    ["stops", stop],
  ];
  for (const [kind, row] of rows) {
    expect((await owner.insert(kind, row)).type).toBe("ok");
  }
});

it("strangers and signed-out users see and change nothing", async () => {
  for (const uid of [X, null]) {
    const store = raw(uid);
    for (const path of [`clocks/${T}`, `trips/${T}`, `trips/${T}/stops/${S}`]) {
      await assertFails(getDoc(doc(store, path)));
      await assertFails(updateDoc(doc(store, path), { rev: 9 }));
      await assertFails(deleteDoc(doc(store, path)));
    }
    for (const path of [
      "clocks",
      "trips",
      "invites",
      "passes",
      `trips/${T}/people`,
    ]) {
      await assertFails(getDocs(collection(store, path)));
    }
  }
  expect(await remote(X).clocks()).toEqual([]);
  expect(await remote(X).get("stops", S, T)).toBeNull();
  expect(await remote(X).update("stops", stop, 4)).toEqual({ type: "stale" });
  expect(
    await remote(X).insert("stops", { ...stop, id: randomUUID() }),
  ).toEqual(refused("trip_missing"));
  await assertFails(
    forge(X, `trips/${T}/stops/${S}`, { ...stop, name: "hacked" }),
  );
  await assertFails(updateDoc(doc(raw(X), "clocks", T), { members: [O, X] }));
});

it("rev counts every write of the trip and cannot be chosen", async () => {
  const owner = remote(O);
  expect(await owner.clocks()).toEqual([{ trip_id: T, rev: 4 }]);
  expect(await owner.update("stops", { ...stop, note: "a" }, 4)).toMatchObject({
    type: "ok",
    row: { rev: 5 },
  });
  expect(await owner.update("stops", { ...stop, note: "b" }, 4)).toEqual({
    type: "stale",
  });
  expect(await owner.insert("stops", stop)).toEqual({ type: "stale" });
  const path = `trips/${T}/stops/${S}`;
  await assertSucceeds(forge(O, path, stop));
  await assertFails(forge(O, path, { ...stop, rev: 99 }));
  await assertFails(forge(O, path, stop, { rev: 99 }));
  await assertFails(forge(O, path, stop, { rev: 1 }));
  await assertFails(setDoc(doc(raw(O), path), { ...stop, rev: 5 }));
  await assertFails(forge(O, path, { ...stop, trip_id: randomUUID() }));
  await assertFails(forge(O, `trips/${T}`, { ...trip, owner_id: M }));
  await assertFails(updateDoc(doc(raw(O), "clocks", T), { owner: M }));
});

it("changes come in order, page by kind, only between two revs", async () => {
  const owner = remote(O);
  const revs = async (kind: Kind, after: number, upTo: number) =>
    (await owner.changes(kind, T, after, upTo)).map((row) => row.rev);
  expect(await revs("trips", 0, 4)).toEqual([1]);
  expect(await revs("trips", 1, 4)).toEqual([]);
  expect(await revs("people", 0, 4)).toEqual([2, 3]);
  expect(await revs("people", 2, 4)).toEqual([3]);
  expect(await revs("people", 0, 2)).toEqual([2]);
});

it("many writes at the same time all arrive with different revs", async () => {
  await join();
  const ids = Array.from({ length: 6 }, () => randomUUID());
  const results = await Promise.all(
    ids.map((id, i) =>
      remote(i % 2 ? O : M).insert("stops", { ...stop, id, position: i }),
    ),
  );
  const revs = results.map((r) => (r.type === "ok" ? r.row.rev : r.type));
  expect(new Set(revs).size).toBe(6);
  expect(revs.every((rev) => typeof rev === "number")).toBe(true);
});

it("bad trips and stops are refused", async () => {
  for (const bad of [
    { name: "" },
    { end_date: "2027-01-09" },
    { end_date: "2027-04-01" },
    { currency: "rupee" },
    { extra: 1 },
  ]) {
    await assertFails(forge(O, `trips/${T}`, { ...trip, ...bad }));
  }
  await assertSucceeds(
    forge(O, `trips/${T}`, { ...trip, end_date: "2027-03-11" }),
  );
  for (const bad of [
    { day: 62 },
    { day: 1.5 },
    { name: "x".repeat(121) },
    { start_time: "25:00" },
    { lat: null },
    { lat: 91 },
    { extra: 1 },
  ]) {
    await assertFails(forge(O, `trips/${T}/stops/${S}`, { ...stop, ...bad }));
  }
  await assertSucceeds(
    forge(O, `trips/${T}/stops/${S}`, {
      ...stop,
      day: null,
      lat: null,
      lng: null,
      start_time: null,
    }),
  );
});

it("invite: preview, take a name, join twice, members edit", async () => {
  const c = await invite();
  expect(c).toMatch(/^[2-9A-HJ-NP-Z]{10}$/);
  expect(await previewInvite(db(M), M, c)).toMatchObject({
    trip_id: T,
    name: "Goa",
    joined: false,
    free_people: [{ id: PM, name: "Mira" }],
  });
  // The code shows the trip and its people, never places or expenses.
  await assertFails(getDocs(collection(raw(M), `trips/${T}/stops`)));
  await assertFails(getDocs(collection(raw(M), `trips/${T}/expenses`)));
  await assertFails(forge(M, `trips/${T}/stops/${S}`, stop));

  await joinTrip(db(M), M, c, { personId: PM });
  await joinTrip(db(M), M, c, asNew("again"));
  expect(await remote(M).changes("people", T, 0, 99)).toHaveLength(2);
  expect((await previewInvite(db(M), M, c))?.joined).toBe(true);
  await expect(joinTrip(db(X), X, c, { personId: PM })).rejects.toThrow(
    "name_taken",
  );
  expect((await previewInvite(db(X), X, c))?.free_people).toEqual([]);

  expect((await remote(M).update("stops", stop, 4)).type).toBe("ok");
  expect(await remote(M).update("trips", trip, 1)).toEqual(
    refused("owner_only"),
  );
  await assertFails(forge(M, `trips/${T}`, { ...trip, name: "x" }));
  await expect(createInvite(db(M), M, T, code())).rejects.toThrow("owner_only");
});

it("an old, replaced or made-up code opens nothing", async () => {
  const first = await invite();
  const second = await invite();
  expect(await previewInvite(db(X), X, first)).toBeNull();
  await expect(joinTrip(db(X), X, first, asNew())).rejects.toThrow(
    "invite_invalid",
  );
  expect(await previewInvite(db(X), X, code())).toBeNull();
  expect(await previewInvite(db(X), X, second)).not.toBeNull();

  await env.withSecurityRulesDisabled((admin) =>
    updateDoc(doc(admin.firestore(), "clocks", T), {
      "invite.created_at": Timestamp.fromMillis(Date.now() - 8 * 86_400_000),
    }),
  );
  expect(await previewInvite(db(X), X, second)).toBeNull();
  await expect(joinTrip(db(X), X, second, asNew())).rejects.toThrow(
    "invite_invalid",
  );
  // Nobody can take over a code, a pass, or point a code at another trip.
  await assertFails(setDoc(doc(raw(X), "invites", second), { trip_id: T }));
  await assertFails(setDoc(doc(raw(O), "invites", code()), { trip_id: T }));
  await assertFails(setDoc(doc(raw(X), "passes", M), { code: second }));
  await assertFails(getDoc(doc(raw(X), "passes", M)));
});

it("someone with the code can only add themselves, once", async () => {
  const c = await invite();
  await setDoc(doc(raw(X), "passes", X), { code: c });
  const id = randomUUID();
  const path = `trips/${T}/people/${id}`;
  const people = { [PO]: O, [PM]: null };
  // Adding a plain name, or someone else's account.
  await assertFails(
    forge(X, path, person(id, "n"), {
      people: { ...people, [id]: null },
      last: id,
    }),
  );
  await assertFails(
    forge(X, path, person(id, "n", M), {
      people: { ...people, [id]: M },
      members: [O, M],
      last: id,
    }),
  );
  // Joining without a person row, or changing the name while joining.
  await assertFails(
    updateDoc(doc(raw(X), "clocks", T), {
      people: { ...people, [id]: X },
      members: [O, X],
      last: id,
      rev: increment(1),
    }),
  );
  await assertFails(
    forge(X, `trips/${T}/people/${PM}`, person(PM, "Renamed", X), {
      people: { ...people, [PM]: X },
      members: [O, X],
      last: PM,
    }),
  );
  // Adding a friend to the members on the way.
  await assertFails(
    forge(X, path, person(id, "n", X), {
      people: { ...people, [id]: X },
      members: [O, X, M],
      last: id,
    }),
  );
  await assertSucceeds(
    forge(X, path, person(id, "n", X), {
      people: { ...people, [id]: X },
      members: [O, X],
      last: id,
    }),
  );
  expect(await remote(X).update("people", person(PM, "Mira", X), 3)).toEqual(
    refused("name_taken"),
  );
});

it("only the owner removes a joined person, who then loses access", async () => {
  await join();
  await join(X, asNew());
  const mira = (await remote(O).get("people", PM, T))!;
  const removed = { ...mira.data, deleted_at: GONE };
  expect(await remote(X).update("people", removed, mira.rev)).toEqual(
    refused("owner_only"),
  );
  expect(
    await remote(X).update("people", { ...mira.data, user_id: null }, mira.rev),
  ).toEqual(refused("owner_only"));
  const owner = (await remote(O).get("people", PO, T))!;
  expect(
    await remote(M).update(
      "people",
      { ...owner.data, deleted_at: GONE },
      owner.rev,
    ),
  ).toEqual(refused("owner_stays"));
  // The same through a changed app.
  const clock = (await getDoc(doc(raw(O), "clocks", T))).data()!;
  const without = { ...clock.people };
  delete without[PM];
  const kick = {
    people: without,
    members: [O, X],
    last: PM,
    invite: null,
  };
  await assertFails(forge(X, `trips/${T}/people/${PM}`, removed, kick));
  await assertFails(
    forge(O, `trips/${T}/people/${PM}`, removed, {
      ...kick,
      invite: clock.invite,
    }),
  );
  await assertFails(
    forge(O, `trips/${T}/people/${PM}`, removed, {
      ...kick,
      members: clock.members,
    }),
  );
  expect(
    await remote(O).insert("people", person(randomUUID(), "f", "someoneElse")),
  ).toEqual(refused("not_your_account"));

  const c = clock.invite.code;
  const done = await remote(O).update("people", removed, mira.rev);
  expect(done.type).toBe("ok");
  expect(await remote(M).clocks()).toEqual([]);
  expect(await remote(M).get("trips", T, T)).toBeNull();
  await expect(joinTrip(db(M), M, c, asNew())).rejects.toThrow(
    "invite_invalid",
  );

  // Undo by the owner brings the same account back; nobody else can.
  const rev = done.type === "ok" ? done.row.rev : 0;
  expect(await remote(X).update("people", mira.data, rev)).toEqual(
    refused("not_your_account"),
  );
  expect((await remote(O).update("people", mira.data, rev)).type).toBe("ok");
  expect(await remote(M).clocks()).toHaveLength(1);
});

it("a member can leave, rename people and add names", async () => {
  await join();
  const mira = (await remote(M).get("people", PM, T))!;
  const renamed = await remote(M).update(
    "people",
    { ...mira.data, name: "Mira P" },
    mira.rev,
  );
  expect(renamed.type).toBe("ok");
  const id = randomUUID();
  expect((await remote(M).insert("people", person(id, "Ravi"))).type).toBe(
    "ok",
  );
  const rev = (await remote(M).get("people", PM, T))!.rev;
  expect(
    (await remote(M).update("people", { ...mira.data, deleted_at: GONE }, rev))
      .type,
  ).toBe("ok");
  expect(await remote(M).clocks()).toEqual([]);
});

it("expenses must add up and use people of the trip", async () => {
  const owner = remote(O);
  const id = randomUUID();
  const path = `trips/${T}/expenses/${id}`;
  expect(
    (await owner.insert("expenses", expense({ [PO]: 50, [PM]: 50 }))).type,
  ).toBe("ok");
  const wrong: [string, Rows["expenses"]][] = [
    ["bad_split", expense({ [PO]: 50 }, { id })],
    ["unknown_person", expense({ [randomUUID()]: 100 }, { id })],
    ["unknown_person", expense({ [PO]: 100 }, { id, paid_by: randomUUID() })],
  ];
  for (const [reason, row] of wrong) {
    expect(await owner.insert("expenses", row)).toEqual(refused(reason));
    await assertFails(forge(O, path, row));
  }
  for (const split of [
    { [PO]: -50, [PM]: 150 },
    { [PO]: "100" },
    { [PO]: 50.5, [PM]: 49.5 },
    {},
  ]) {
    await assertFails(forge(O, path, { ...expense({}), id, split }));
  }
  await assertFails(
    forge(O, path, expense({ [PO]: 1.5 }, { id, amount: 1.5 })),
  );

  const mira = (await owner.get("people", PM, T))!;
  const removed = { ...mira.data, deleted_at: GONE };
  expect(await owner.update("people", removed, mira.rev)).toEqual(
    refused("person_in_use"),
  );
  const food = (await owner.get("expenses", E, T))!;
  await owner.update("expenses", { ...food.data, deleted_at: GONE }, food.rev);
  expect((await owner.update("people", removed, mira.rev)).type).toBe("ok");
});

it("a split can have 30 people, not 31", async () => {
  const owner = remote(O);
  const ids = [PO, PM];
  while (ids.length < 31) {
    const id = randomUUID();
    ids.push(id);
    await owner.insert("people", person(id, `P${ids.length}`));
  }
  const split = (n: number) =>
    Object.fromEntries(ids.slice(0, n).map((id) => [id, 10]));
  const big = (n: number) => expense(split(n), { amount: n * 10 });
  expect(await owner.insert("expenses", big(31))).toEqual(
    refused("too_many_people"),
  );
  await assertFails(forge(O, `trips/${T}/expenses/${E}`, big(31)));
  expect((await owner.insert("expenses", big(30))).type).toBe("ok");
});

it("phones hear about changes of their trips", async () => {
  await join();
  let calls = 0;
  const stopWatching = watchTrips(db(M), M, () => (calls += 1));
  await expect.poll(() => calls).toBe(1);
  await remote(O).insert("stops", { ...stop, id: randomUUID() });
  await expect.poll(() => calls).toBe(2);
  stopWatching();
});

it("deleting an account removes own trips and only unlinks in others", async () => {
  await join();
  await deleteCloudData(db(M), M);
  expect((await remote(O).get("people", PM, T))!.data).toMatchObject({
    name: "Mira",
    user_id: null,
  });
  expect(await remote(M).clocks()).toEqual([]);

  await join(M);
  await deleteCloudData(db(O), O);
  await env.withSecurityRulesDisabled(async (admin) => {
    const store = admin.firestore();
    for (const path of [
      "clocks",
      "trips",
      "invites",
      `trips/${T}/people`,
      `trips/${T}/stops`,
    ]) {
      expect((await getDocs(collection(store, path))).size, path).toBe(0);
    }
  });
});
