import type { Kind } from "./rows";

/** Fields that only make sense together. They are taken from one side. */
const GROUPS: Record<Kind, string[][]> = {
  trips: [["start_date", "end_date"]],
  people: [],
  stops: [
    ["day", "position"],
    ["lat", "lng"],
  ],
  expenses: [["kind", "amount", "paid_by", "split"]],
};

type Fields = Record<string, unknown>;

export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const x = a as Fields;
  const y = b as Fields;
  const keys = Object.keys(x);
  return (
    keys.length === Object.keys(y).length &&
    keys.every((key) => key in y && same(x[key], y[key]))
  );
}

/**
 * Three-way merge. `base` is what both sides started from.
 * A field this phone changed keeps the phone's value; every other field
 * takes the server's value.
 */
export function mergeRow<T extends object>(
  kind: Kind,
  base: T,
  local: T,
  server: T,
): T {
  const b = base as Fields;
  const l = local as Fields;
  const result: Fields = { ...(server as Fields) };
  const grouped = new Set(GROUPS[kind].flat());
  const units = [
    ...GROUPS[kind],
    ...Object.keys(server)
      .filter((key) => !grouped.has(key))
      .map((key) => [key]),
  ];
  for (const unit of units) {
    if (unit.some((key) => !same(b[key], l[key]))) {
      for (const key of unit) result[key] = l[key];
    }
  }
  return result as T;
}
