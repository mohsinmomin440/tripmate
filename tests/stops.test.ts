import { describe, expect, it } from "vitest";
import type { Rows } from "../src/core/rows";
import {
  moveStopToDay,
  nextStopPosition,
  numberedStops,
  outOfOrderTimeIds,
  reorderStopByStep,
  validateStopForm,
} from "../src/core/stops";

const TRIP = "11111111-1111-4111-8111-111111111111";

const makeStop = (
  id: string,
  day: number | null,
  position: number,
  start_time: string | null = null,
): Rows["stops"] => ({
  id,
  trip_id: TRIP,
  day,
  position,
  name: `Stop ${id}`,
  note: "",
  start_time,
  lat: null,
  lng: null,
  deleted_at: null,
});

describe("stops core", () => {
  it("numbers stops sequentially for a day or Ideas", () => {
    const stops = [
      makeStop("b", 1, 2),
      makeStop("a", 1, 1),
      makeStop("i", null, 1),
    ];
    expect(numberedStops(stops, 1).map((x) => [x.stop.id, x.number])).toEqual([
      ["a", 1],
      ["b", 2],
    ]);
    expect(numberedStops(stops, null).map((x) => [x.stop.id, x.number])).toEqual([
      ["i", 1],
    ]);
  });

  it("flags out-of-order start times without re-sorting", () => {
    const stops = [
      makeStop("a", 1, 1, "09:00"),
      makeStop("b", 1, 2, "14:00"),
      makeStop("c", 1, 3, null),
      makeStop("d", 1, 4, "11:30"),
      makeStop("e", 1, 5, "14:00"),
      makeStop("f", 1, 6, "13:59"),
    ];
    const flagged = outOfOrderTimeIds(stops);
    expect([...flagged].sort()).toEqual(["d", "f"]);
  });

  it("computes next position and supports step up/down and move to day", () => {
    const stops = [
      makeStop("a", 1, 1),
      makeStop("b", 1, 2),
      makeStop("c", 1, 3),
      makeStop("d", 2, 4),
    ];

    expect(nextStopPosition(stops, 1)).toBe(4);
    expect(nextStopPosition(stops, 3)).toBe(1);

    expect(reorderStopByStep(stops, "a", 1, -1)).toEqual([]);
    expect(reorderStopByStep(stops, "c", 1, 1)).toEqual([]);
    expect(reorderStopByStep(stops, "b", 1, -1)).toEqual([
      { id: "b", day: 1, position: 0 },
    ]);
    expect(reorderStopByStep(stops, "b", 1, 1)).toEqual([
      { id: "b", day: 1, position: 4 },
    ]);

    expect(moveStopToDay(stops, "b", 2)).toEqual([
      { id: "b", day: 2, position: 5 },
    ]);
    expect(moveStopToDay(stops, "b", null)).toEqual([
      { id: "b", day: null, position: 1 },
    ]);
  });

  it("validates stop form fields", () => {
    expect(
      validateStopForm(
        { name: "Baga Beach", note: "", day: 1, start_time: "09:30" },
        3,
      ),
    ).toEqual({ ok: true, errors: {} });

    const bad = validateStopForm(
      { name: "   ", note: "x".repeat(1001), day: 5, start_time: "25:99" },
      3,
    );
    expect(bad.ok).toBe(false);
    expect(bad.errors.name).toBeDefined();
    expect(bad.errors.note).toBeDefined();
    expect(bad.errors.day).toBeDefined();
    expect(bad.errors.start_time).toBeDefined();
  });
});
