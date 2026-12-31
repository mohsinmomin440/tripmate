import { describe, expect, it } from "vitest";
import type { Rows } from "../src/core/rows";
import {
  formatDateRange,
  formatDayChipDate,
  formatShortDate,
  isIsoDate,
  localTodayIso,
  sortTrips,
  stopsMovedToIdeasOnShorten,
  tripDayLabel,
  tripStatus,
  validateTripForm,
} from "../src/core/trips";

const makeTrip = (
  id: string,
  start_date: string,
  end_date: string,
  name = id,
): Rows["trips"] => ({
  id,
  owner_id: null,
  name,
  destination: "Goa",
  start_date,
  end_date,
  currency: "INR",
  deleted_at: null,
});

const makeStop = (
  id: string,
  day: number | null,
  deleted_at: string | null = null,
): Rows["stops"] => ({
  id,
  trip_id: "11111111-1111-4111-8111-111111111111",
  day,
  position: 1,
  name: id,
  note: "",
  start_time: null,
  lat: null,
  lng: null,
  deleted_at,
});

describe("trips core", () => {
  it("computes status and day progress labels", () => {
    const trip = makeTrip("t1", "2027-01-10", "2027-01-14");
    expect(tripStatus(trip, "2027-01-08")).toBe("upcoming");
    expect(tripStatus(trip, "2027-01-10")).toBe("current");
    expect(tripStatus(trip, "2027-01-11")).toBe("current");
    expect(tripStatus(trip, "2027-01-14")).toBe("current");
    expect(tripStatus(trip, "2027-01-15")).toBe("past");

    expect(tripDayLabel(trip, "2027-01-11")).toBe("Day 2 of 5");
    expect(tripDayLabel(trip, "2027-01-09")).toBe("Tomorrow · 5 days");
    expect(tripDayLabel(trip, "2027-01-07")).toBe("In 3 days · 5 days");
    expect(tripDayLabel(trip, "2027-01-20")).toBe("5 days");
  });

  it("sorts current, upcoming, and past trips", () => {
    const tCur = makeTrip("cur", "2027-01-09", "2027-01-12");
    const tUp2 = makeTrip("up2", "2027-02-01", "2027-02-03");
    const tUp1 = makeTrip("up1", "2027-01-20", "2027-01-22");
    const tPastOld = makeTrip("old", "2026-12-01", "2026-12-03");
    const tPastRecent = makeTrip("recent", "2027-01-01", "2027-01-05");

    const sorted = sortTrips(
      [tPastOld, tUp2, tCur, tPastRecent, tUp1],
      "2027-01-10",
    );
    expect(sorted.current.map((t) => t.id)).toEqual(["cur"]);
    expect(sorted.upcoming.map((t) => t.id)).toEqual(["up1", "up2"]);
    expect(sorted.past.map((t) => t.id)).toEqual(["recent", "old"]);
  });

  it("validates dates, length limit, currency lock, and required names", () => {
    expect(isIsoDate("2027-02-28")).toBe(true);
    expect(isIsoDate("2027-02-29")).toBe(false);
    expect(isIsoDate("bad")).toBe(false);

    const valid = validateTripForm(
      {
        name: "Goa",
        destination: "North Goa",
        start_date: "2027-01-10",
        end_date: "2027-01-12",
        currency: "INR",
        meName: "Ali",
      },
      { requireMeName: true, hasExpenses: false },
    );
    expect(valid).toEqual({ ok: true, errors: {} });

    const badOrder = validateTripForm(
      {
        name: "Goa",
        destination: "",
        start_date: "2027-01-12",
        end_date: "2027-01-10",
        currency: "INR",
      },
      { requireMeName: false, hasExpenses: false },
    );
    expect(badOrder.ok).toBe(false);
    expect(badOrder.errors.end_date).toMatch(/on or after/i);

    const tooLong = validateTripForm(
      {
        name: "Long",
        destination: "",
        start_date: "2027-01-01",
        end_date: "2027-03-03", // 62 days in non-leap 2027
        currency: "INR",
      },
      { requireMeName: false, hasExpenses: false },
    );
    expect(tooLong.ok).toBe(false);
    expect(tooLong.errors.end_date).toMatch(/61 days/);

    const max61 = validateTripForm(
      {
        name: "Max",
        destination: "",
        start_date: "2027-01-01",
        end_date: "2027-03-02", // 31 + 28 + 2 = 61 days
        currency: "INR",
      },
      { requireMeName: false, hasExpenses: false },
    );
    expect(max61.ok).toBe(true);

    const lockedCurrency = validateTripForm(
      {
        name: "Goa",
        destination: "",
        start_date: "2027-01-10",
        end_date: "2027-01-12",
        currency: "USD",
      },
      { requireMeName: false, hasExpenses: true, originalCurrency: "INR" },
    );
    expect(lockedCurrency.ok).toBe(false);
    expect(lockedCurrency.errors.currency).toMatch(/cannot be changed/i);

    const missingMe = validateTripForm(
      {
        name: "Goa",
        destination: "",
        start_date: "2027-01-10",
        end_date: "2027-01-12",
        currency: "INR",
        meName: "   ",
      },
      { requireMeName: true, hasExpenses: false },
    );
    expect(missingMe.ok).toBe(false);
    expect(missingMe.errors.meName).toBeDefined();
  });

  it("identifies active stops that move to Ideas when shortening a trip", () => {
    const stops = [
      makeStop("s1", 1),
      makeStop("s2", 3),
      makeStop("s3", 4),
      makeStop("s4", 5, "2027-01-01T00:00:00Z"),
      makeStop("s5", null),
    ];
    expect(stopsMovedToIdeasOnShorten(stops, 3).map((s) => s.id)).toEqual([
      "s3",
    ]);
    expect(stopsMovedToIdeasOnShorten(stops, 2).map((s) => s.id)).toEqual([
      "s2",
      "s3",
    ]);
  });

  it("formats dates in UTC without timezone drift", () => {
    expect(formatShortDate("2027-03-01")).toBe("1 Mar");
    expect(formatDayChipDate("2027-01-10")).toBe("Sun 10");
    expect(formatDateRange("2027-01-10", "2027-01-10")).toBe("10 Jan 2027");
    expect(formatDateRange("2027-01-10", "2027-01-12")).toBe("10–12 Jan 2027");
    expect(formatDateRange("2027-02-27", "2027-03-01")).toBe(
      "27 Feb – 1 Mar 2027",
    );
    expect(formatDateRange("2026-12-30", "2027-01-02")).toBe(
      "30 Dec 2026 – 2 Jan 2027",
    );
    expect(localTodayIso(new Date(2027, 0, 5, 23, 59))).toBe("2027-01-05");
  });
});
