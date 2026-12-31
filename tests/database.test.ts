import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeEach, expect, it } from "vitest";
const O = "aaaaaaaa-0000-4000-8000-000000000001",
  M = "aaaaaaaa-0000-4000-8000-000000000002",
  X = "aaaaaaaa-0000-4000-8000-000000000003";
const T = "bbbbbbbb-0000-4000-8000-000000000001",
  PO = "cccccccc-0000-4000-8000-000000000001",
  PM = "cccccccc-0000-4000-8000-000000000002",
  S = "dddddddd-0000-4000-8000-000000000001",
  E = "eeeeeeee-0000-4000-8000-000000000001";
let db: PGlite;
const as = async (user: string | null, sql: string, p: unknown[] = []) => {
  await db.exec(
    `reset role; select set_config('test.uid', '${user ?? ""}', false); set role ${user ? "authenticated" : "anon"};`,
  );
  try {
    return (await db.query<Record<string, unknown>>(sql, p)).rows;
  } finally {
    await db.exec("reset role");
  }
};
const setup = async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users (id uuid primary key);
   create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
   grant usage on schema auth, public to anon, authenticated; create publication supabase_realtime;`);
  await db.exec(readFileSync("supabase/migrations/0001_trips.sql", "utf8"));
  await db.exec(`insert into auth.users values ('${O}'), ('${M}'), ('${X}')`);
};
const expense = (id: string, amount: number, split: object, by = PO) =>
  as(
    O,
    "insert into expenses (id, trip_id, kind, title, amount, paid_by, split, spent_on) values ($1,$2,'expense','Food',$3,$4,$5,'2027-01-10') returning rev",
    [id, T, amount, by, JSON.stringify(split)],
  );
beforeEach(async () => {
  await setup();
  await as(
    O,
    "insert into trips (id, owner_id, name, start_date, end_date, currency) values ($1,$2,'Goa','2027-01-10','2027-01-12','INR') returning *",
    [T, O],
  );
  await as(
    O,
    "insert into people (id, trip_id, name, user_id) values ($1,$2,'Owner',$3)",
    [PO, T, O],
  );
  await as(O, "insert into people (id, trip_id, name) values ($1,$2,'Mira')", [
    PM,
    T,
  ]);
  await as(
    O,
    "insert into stops (id, trip_id, day, position, name) values ($1,$2,1,1,'Baga')",
    [S, T],
  );
}, 60000);
const join = async (user = M, person: string | null = PM) => {
  const [{ c }] = await as(O, "select create_invite($1) as c", [T]);
  return as(user, "select join_trip($1,$2,'New') as t", [c, person]);
};

it("strangers and signed-out users see and change nothing", async () => {
  for (const t of ["trips", "people", "stops", "expenses", "trip_clock"]) {
    expect(await as(X, `select * from ${t}`)).toEqual([]);
    await expect(as(null, `select * from ${t}`)).rejects.toThrow(/permission/);
  }
  await expect(as(X, "select * from trip_invites")).rejects.toThrow(
    /permission/,
  );
  expect(await as(X, "update stops set name='x' returning id")).toEqual([]);
  await expect(
    as(
      X,
      "insert into stops (id, trip_id, position, name) values (gen_random_uuid(),$1,1,'x')",
      [T],
    ),
  ).rejects.toThrow(/row-level/);
  await expect(
    as(
      X,
      "insert into people (id, trip_id, name, user_id) values (gen_random_uuid(),$1,'x',$2)",
      [T, X],
    ),
  ).rejects.toThrow(/row-level/);
  await expect(as(O, "delete from stops")).rejects.toThrow(/permission/);
  await expect(as(null, "select get_invite('x')")).rejects.toThrow(
    /permission/,
  );
  await expect(as(O, "update trip_clock set rev=0")).rejects.toThrow(
    /permission/,
  );
});
it("rev counts every write of the trip and cannot be set by the app", async () => {
  expect((await as(O, "select rev from trip_clock"))[0].rev).toBe(4);
  expect(
    (
      await as(O, "update stops set note='a', rev=99 where rev=4 returning rev")
    )[0].rev,
  ).toBe(5);
  expect(
    await as(O, "update stops set note='b' where rev=4 returning rev"),
  ).toEqual([]);
  await expect(
    as(O, "update stops set trip_id=gen_random_uuid()"),
  ).rejects.toThrow();
  await expect(as(O, "update trips set owner_id=$1", [M])).rejects.toThrow();
});
it("invite: preview, take a name, join twice, members edit", async () => {
  const [{ c }] = await as(O, "select create_invite($1) as c", [T]);
  expect(c).toMatch(/^[2-9A-HJ-NP-Z]{10}$/);
  const [{ i }] = await as(M, "select get_invite($1) as i", [
    String(c).toLowerCase(),
  ]);
  expect(i).toMatchObject({
    name: "Goa",
    joined: false,
    free_people: [{ id: PM, name: "Mira" }],
  });
  await as(M, "select join_trip($1,$2,null)", [c, PM]);
  await as(M, "select join_trip($1,null,'again')", [c]);
  expect(await as(M, "select id from people")).toHaveLength(2);
  await expect(as(X, "select join_trip($1,$2,null)", [c, PM])).rejects.toThrow(
    /name_taken/,
  );
  expect(await as(M, "update stops set note='m' returning id")).toHaveLength(1);
  expect(await as(M, "update trips set name='x' returning id")).toEqual([]);
  await expect(as(M, "select create_invite($1)", [T])).rejects.toThrow(
    /owner_only/,
  );
  await db.exec(
    "update trip_invites set expires_at = now() - interval '1 day'",
  );
  await expect(as(X, "select join_trip($1,null,'x')", [c])).rejects.toThrow(
    /invite_invalid/,
  );
  expect((await as(X, "select get_invite($1) as i", [c]))[0].i).toBeNull();
});
it("only the owner removes a joined person, who then loses access", async () => {
  await join();
  await join(X, null);
  await expect(
    as(X, "update people set deleted_at=now() where id=$1", [PM]),
  ).rejects.toThrow(/owner_only/);
  await expect(
    as(X, "update people set user_id=null where id=$1", [PM]),
  ).rejects.toThrow(/owner_only/);
  await expect(
    as(M, "update people set deleted_at=now() where id=$1", [PO]),
  ).rejects.toThrow(/owner_/);
  await expect(
    as(
      O,
      "insert into people (id, trip_id, name, user_id) values (gen_random_uuid(),$1,'f',$2)",
      [T, M],
    ),
  ).rejects.toThrow(/not_your_account/);
  await as(O, "update people set deleted_at=now() where id=$1", [PM]);
  expect(await as(M, "select * from trips")).toEqual([]);
  expect((await db.query("select * from trip_invites")).rows).toEqual([]);
});
it("expenses must add up and use people of the trip", async () => {
  expect(await expense(E, 100, { [PO]: 50, [PM]: 50 })).toHaveLength(1);
  const id = "eeeeeeee-0000-4000-8000-000000000002";
  await expect(expense(id, 100, { [PO]: 50 })).rejects.toThrow(/bad_split/);
  await expect(expense(id, 100, { [PO]: -50, [PM]: 150 })).rejects.toThrow(
    /bad_split/,
  );
  await expect(expense(id, 100, { [PO]: "100" })).rejects.toThrow(/bad_split/);
  await expect(expense(id, 100, { [X]: 100 })).rejects.toThrow(
    /unknown_person/,
  );
  await expect(expense(id, 100, { [PO]: 100 }, X)).rejects.toThrow(
    /unknown_person/,
  );
  await expect(
    as(O, "update people set deleted_at=now() where id=$1", [PM]),
  ).rejects.toThrow(/person_in_use/);
  await as(O, "update expenses set deleted_at=now()");
  await as(O, "update people set deleted_at=now() where id=$1", [PM]);
});
it("deleting an account removes own trips and only unlinks in others", async () => {
  await join();
  await as(M, "select delete_my_account()");
  expect(
    (await as(O, "select user_id from people where id=$1", [PM]))[0].user_id,
  ).toBeNull();
  await as(O, "select delete_my_account()");
  for (const t of ["trips", "people", "stops", "trip_clock"])
    expect((await db.query(`select * from ${t}`)).rows).toEqual([]);
  expect((await db.query("select * from auth.users")).rows).toHaveLength(1);
});
