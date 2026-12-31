import { z } from "zod";

const id = z.uuid();
const account = z.string().min(1).max(128); // Firebase user id
const date = z.iso.date();
const stamp = z.string().nullable();
const minor = z.number().int().positive().max(1_000_000_000_000);

// Field names match the Firestore documents, so rows need no renaming.
export const schemas = {
  trips: z.object({
    id,
    owner_id: account.nullable(),
    name: z.string().trim().min(1).max(80),
    destination: z.string().max(120),
    start_date: date,
    end_date: date,
    currency: z.string().regex(/^[A-Z]{3}$/),
    deleted_at: stamp,
  }),
  people: z.object({
    id,
    trip_id: id,
    name: z.string().trim().min(1).max(40),
    user_id: account.nullable(),
    deleted_at: stamp,
  }),
  stops: z.object({
    id,
    trip_id: id,
    day: z.number().int().min(1).max(61).nullable(), // null: not planned yet
    position: z.number(),
    name: z.string().trim().min(1).max(120),
    note: z.string().max(1000),
    start_time: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .nullable(),
    lat: z.number().min(-90).max(90).nullable(),
    lng: z.number().min(-180).max(180).nullable(),
    deleted_at: stamp,
  }),
  expenses: z.object({
    id,
    trip_id: id,
    kind: z.enum(["expense", "payment"]),
    title: z.string().trim().min(1).max(80),
    amount: minor,
    paid_by: id,
    split: z.record(id, z.number().int().nonnegative()),
    spent_on: date,
    deleted_at: stamp,
  }),
};

export type Kind = keyof typeof schemas;
export type Rows = { [K in Kind]: z.infer<(typeof schemas)[K]> };
export type AnyRow = Rows[Kind];

/** Parents first: the server checks that a row's trip and people exist. */
export const KINDS: readonly Kind[] = ["trips", "people", "stops", "expenses"];

export const tripIdOf = (row: AnyRow): string =>
  "trip_id" in row ? row.trip_id : row.id;
