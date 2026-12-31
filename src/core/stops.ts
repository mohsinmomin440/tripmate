import { moveStop, stopsOfDay, type Move } from "./plan";
import type { Rows } from "./rows";

type Stop = Rows["stops"];

export type NumberedStop = {
  stop: Stop;
  number: number;
};

export function numberedStops(stops: Stop[], day: number | null): NumberedStop[] {
  return stopsOfDay(stops, day).map((stop, index) => ({
    stop,
    number: index + 1,
  }));
}

/**
 * Returns stop IDs whose start_time is strictly earlier than a preceding
 * timed stop in the same day. Times are shown as a hint, never auto-sorted.
 */
export function outOfOrderTimeIds(dayStops: Stop[]): Set<string> {
  const flagged = new Set<string>();
  let latestTime: string | null = null;
  for (const stop of dayStops) {
    if (stop.deleted_at || !stop.start_time) continue;
    if (latestTime !== null && stop.start_time < latestTime) {
      flagged.add(stop.id);
    }
    if (latestTime === null || stop.start_time > latestTime) {
      latestTime = stop.start_time;
    }
  }
  return flagged;
}

export function nextStopPosition(stops: Stop[], day: number | null): number {
  const list = stopsOfDay(stops, day);
  if (list.length === 0) return 1;
  return list[list.length - 1].position + 1;
}

export function reorderStopByStep(
  stops: Stop[],
  id: string,
  day: number | null,
  delta: -1 | 1,
): Move[] {
  const list = stopsOfDay(stops, day);
  const currentIndex = list.findIndex((s) => s.id === id);
  if (currentIndex === -1) return [];
  const nextIndex = currentIndex + delta;
  if (nextIndex < 0 || nextIndex >= list.length) return [];
  const others = list.filter((s) => s.id !== id);
  return moveStop(others, id, day, nextIndex);
}

export function moveStopToDay(
  allStops: Stop[],
  id: string,
  targetDay: number | null,
): Move[] {
  const target = stopsOfDay(allStops, targetDay).filter((s) => s.id !== id);
  return moveStop(target, id, targetDay, target.length);
}

export type StopFormInput = {
  name: string;
  note: string;
  day: number | null;
  start_time: string | null;
};

export type StopFormErrors = Partial<Record<"name" | "note" | "start_time" | "day", string>>;

export function validateStopForm(
  input: StopFormInput,
  maxDays: number,
): { ok: boolean; errors: StopFormErrors } {
  const errors: StopFormErrors = {};
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    errors.name = "Enter a place or stop name.";
  } else if (trimmedName.length > 120) {
    errors.name = "Stop name must be 120 characters or fewer.";
  }

  if (input.note.length > 1000) {
    errors.note = "Note must be 1,000 characters or fewer.";
  }

  if (
    input.start_time !== null &&
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.start_time)
  ) {
    errors.start_time = "Use 24-hour HH:MM time.";
  }

  if (
    input.day !== null &&
    (!Number.isInteger(input.day) || input.day < 1 || input.day > maxDays)
  ) {
    errors.day = `Choose Day 1 to ${maxDays} or Ideas.`;
  }

  return { ok: Object.keys(errors).length === 0, errors };
}
