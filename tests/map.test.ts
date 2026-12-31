import { describe, expect, it } from "vitest";
import {
  OFFLINE_TILE_LIMIT,
  WEATHER_CACHE_MS,
  WEATHER_STALE_MS,
  estimateOfflineTiles,
  formatDistance,
  formatDuration,
  isRouteWithinSnapLimit,
  isWeatherCacheFresh,
  isWeatherStale,
  legLabelsForDayStops,
  mapPinsForDay,
  offlineAreaForStops,
  routeCacheKey,
  searchBiasForTrip,
  straightLineGeoJson,
  weatherAgeLabel,
  weatherChipByDate,
} from "../src/core/map";
import type { Rows } from "../src/core/rows";

const TRIP = "11111111-1111-4111-8111-111111111111";

const makeStop = (
  id: string,
  day: number | null,
  position: number,
  lat: number | null,
  lng: number | null,
): Rows["stops"] => ({
  id,
  trip_id: TRIP,
  day,
  position,
  name: `Stop ${id}`,
  note: "",
  start_time: null,
  lat,
  lng,
  deleted_at: null,
});

describe("map core", () => {
  it("preserves day list numbering on map pins when unlocated stops sit between", () => {
    const stops = [
      makeStop("s1", 1, 1, 15.55, 73.75),
      makeStop("s2", 1, 2, null, null),
      makeStop("s3", 1, 3, 15.49, 73.77),
    ];
    const pins = mapPinsForDay(stops, 1);
    expect(pins.map((p) => [p.id, p.number])).toEqual([
      ["s1", 1],
      ["s3", 3],
    ]);
  });

  it("computes route cache key, snap limit check, and straight line", () => {
    const pts = [
      { lat: 15.55737, lng: 73.75098 },
      { lat: 15.49209, lng: 73.77373 },
    ];
    expect(routeCacheKey(pts)).toBe("route:15.55737,73.75098;15.49209,73.77373");
    expect(
      isRouteWithinSnapLimit([{ distance: 120 }, { distance: 999 }]),
    ).toBe(true);
    expect(
      isRouteWithinSnapLimit([{ distance: 120 }, { distance: 1001 }]),
    ).toBe(false);

    expect(straightLineGeoJson([pts[0]])).toBeNull();
    expect(straightLineGeoJson(pts)).toEqual({
      type: "LineString",
      coordinates: [
        [73.75098, 15.55737],
        [73.77373, 15.49209],
      ],
    });
  });

  it("maps legs to consecutive located stops and skips >1km snaps", () => {
    const stops = [
      makeStop("s1", 1, 1, 15.55, 73.75),
      makeStop("s2", 1, 2, 15.49, 73.77),
      makeStop("s3", 1, 3, 15.6, 73.8),
    ];
    const route = {
      legs: [
        { distance: 9400, duration: 1080 },
        { distance: 5000, duration: 600 },
      ],
      waypoints: [{ distance: 20 }, { distance: 35 }, { distance: 1500 }],
    };
    expect(legLabelsForDayStops(stops, route)).toEqual([
      "18 min · 9.4 km",
      null,
      null,
    ]);
  });

  it("computes search bias and formats distances and durations", () => {
    const bias = searchBiasForTrip([
      makeStop("a", 1, 1, 15.5, 73.7),
      makeStop("b", 1, 2, 15.6, 73.8),
      makeStop("c", 1, 3, null, null),
    ]);
    expect(bias?.lat).toBeCloseTo(15.55, 5);
    expect(bias?.lng).toBeCloseTo(73.75, 5);
    expect(searchBiasForTrip([])).toBeUndefined();

    expect(formatDuration(30)).toBe("1 min");
    expect(formatDuration(1080)).toBe("18 min");
    expect(formatDuration(5400)).toBe("1 hr 30 min");
    expect(formatDistance(450)).toBe("450 m");
    expect(formatDistance(9420)).toBe("9.4 km");
  });

  it("enforces weather cache TTL, stale warning, and trip date filtering", () => {
    const now = 1_000_000_000;
    expect(isWeatherCacheFresh(now - WEATHER_CACHE_MS + 1000, now)).toBe(true);
    expect(isWeatherCacheFresh(now - WEATHER_CACHE_MS, now)).toBe(false);
    expect(isWeatherStale(now - WEATHER_STALE_MS, now)).toBe(false);
    expect(isWeatherStale(now - WEATHER_STALE_MS - 1, now)).toBe(true);
    expect(weatherAgeLabel(now - 7 * 3_600_000, now)).toBe("7 hr ago");

    const chips = weatherChipByDate(
      {
        fetchedAt: now,
        lat: 15.5,
        lng: 73.7,
        days: {
          "2027-01-09": { code: 0, max: 30, min: 22 },
          "2027-01-10": { code: 0, max: 31.4, min: 23 },
          "2027-01-11": { code: 61, max: 27.2, min: 21 },
          "2027-01-13": { code: 2, max: 29, min: 22 },
        },
      },
      "2027-01-10",
      "2027-01-12",
    );
    expect(chips).toEqual({
      "2027-01-10": "31° Clear",
      "2027-01-11": "27° Rain",
    });
  });

  it("plans offline map bounds within the 3,000-tile limit and rejects oversized areas", () => {
    expect(offlineAreaForStops([]).ok).toBe(false);

    const goa = offlineAreaForStops([
      makeStop("g1", 1, 1, 15.5, 73.75),
      makeStop("g2", 2, 1, 15.56, 73.79),
    ]);
    expect(goa.ok).toBe(true);
    if (goa.ok) {
      expect(goa.estimatedTiles).toBeLessThanOrEqual(OFFLINE_TILE_LIMIT);
      expect(estimateOfflineTiles(goa.bounds, goa.minZoom, goa.maxZoom)).toBe(
        goa.estimatedTiles,
      );
    }

    const huge = offlineAreaForStops([
      makeStop("w1", 1, 1, 15.5, 73.75),
      makeStop("w2", 2, 1, 51.5, -0.1),
    ]);
    expect(huge.ok).toBe(false);
  });
});
