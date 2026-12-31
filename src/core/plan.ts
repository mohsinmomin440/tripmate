import type { Rows } from "./rows";

type Stop = Rows["stops"];
const DAY_MS = 86_400_000;
const toMs = (date: string) => Date.parse(`${date}T00:00:00Z`);

/** Counts in UTC, so a clock change in summer cannot add or lose a day. */
export const dayCount = (start: string, end: string): number =>
  Math.round((toMs(end) - toMs(start)) / DAY_MS) + 1;

export const dateOfDay = (start: string, day: number): string =>
  new Date(toMs(start) + (day - 1) * DAY_MS).toISOString().slice(0, 10);

export const stopsOfDay = (stops: Stop[], day: number | null): Stop[] =>
  stops
    .filter((stop) => !stop.deleted_at && stop.day === day)
    .sort((a, b) => a.position - b.position || (a.id < b.id ? -1 : 1));

export type Move = { id: string; day: number | null; position: number };

/** Usually changes only the moved stop. Renumbers the day when the gap is used up. */
export function moveStop(
  target: Stop[], // the target day in order, without the moved stop
  id: string,
  day: number | null,
  index: number,
): Move[] {
  const before = target[index - 1]?.position;
  const after = target[index]?.position;
  let position = 1;
  if (before !== undefined && after !== undefined)
    position = (before + after) / 2;
  else if (before !== undefined) position = before + 1;
  else if (after !== undefined) position = after - 1;
  const fits =
    (before === undefined || position > before) &&
    (after === undefined || position < after);
  if (fits) return [{ id, day, position }];
  const ids = target.map((stop) => stop.id);
  ids.splice(index, 0, id);
  return ids.map((stopId, i) => ({ id: stopId, day, position: i + 1 }));
}
