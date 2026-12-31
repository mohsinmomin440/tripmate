import type { Rows } from "./rows";
import { numberedStops } from "./stops";

export type LatLng = { lat: number; lng: number };

export type MapPinItem = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  number: number;
  stop: Rows["stops"];
};

export function mapPinsForDay(
  stops: Rows["stops"][],
  day: number | null,
): MapPinItem[] {
  return numberedStops(stops, day).flatMap(({ stop, number }) =>
    stop.lat !== null && stop.lng !== null
      ? [
          {
            id: stop.id,
            name: stop.name,
            lat: stop.lat,
            lng: stop.lng,
            number,
            stop,
          },
        ]
      : [],
  );
}

export function searchBiasForTrip(stops: Rows["stops"][]): LatLng | undefined {
  const located = stops.filter(
    (s) => !s.deleted_at && s.lat !== null && s.lng !== null,
  );
  if (located.length === 0) return undefined;
  let latSum = 0;
  let lngSum = 0;
  for (const s of located) {
    latSum += s.lat ?? 0;
    lngSum += s.lng ?? 0;
  }
  return { lat: latSum / located.length, lng: lngSum / located.length };
}

export function routeCacheKey(points: LatLng[]): string {
  return `route:${points.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join(";")}`;
}

export const OSRM_SNAP_LIMIT_METERS = 1000;

export function isRouteWithinSnapLimit(
  waypoints: { distance: number }[],
  maxMeters = OSRM_SNAP_LIMIT_METERS,
): boolean {
  return waypoints.every((w) => w.distance <= maxMeters);
}

export function straightLineGeoJson(
  points: LatLng[],
): GeoJSON.LineString | null {
  if (points.length < 2) return null;
  return {
    type: "LineString",
    coordinates: points.map((p) => [p.lng, p.lat]),
  };
}

export function formatDuration(seconds: number): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem === 0 ? `${hrs} hr` : `${hrs} hr ${rem} min`;
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  return `${km >= 100 ? Math.round(km) : km.toFixed(1)} km`;
}

export function legSummaryText(distance: number, duration: number): string {
  return `${formatDuration(duration)} · ${formatDistance(distance)}`;
}

/**
 * Maps cached route legs to consecutive stops in `dayStops`. A leg is shown only
 * between two adjacent stops that both have coordinates and snapped within 1 km.
 */
export function legLabelsForDayStops(
  dayStops: Rows["stops"][],
  route: {
    legs: { distance: number; duration: number }[];
    waypoints: { distance: number }[];
  } | null,
): (string | null)[] {
  const result: (string | null)[] = Array(dayStops.length).fill(null);
  if (!route) return result;

  const locatedIndexByStopId = new Map<string, number>();
  let locIdx = 0;
  for (const stop of dayStops) {
    if (stop.lat !== null && stop.lng !== null) {
      locatedIndexByStopId.set(stop.id, locIdx);
      locIdx += 1;
    }
  }

  for (let i = 0; i < dayStops.length - 1; i++) {
    const a = dayStops[i];
    const b = dayStops[i + 1];
    const idxA = locatedIndexByStopId.get(a.id);
    const idxB = locatedIndexByStopId.get(b.id);
    if (idxA === undefined || idxB === undefined || idxB !== idxA + 1) continue;
    const leg = route.legs[idxA];
    const wpA = route.waypoints[idxA];
    const wpB = route.waypoints[idxB];
    if (!leg || !wpA || !wpB) continue;
    if (
      wpA.distance <= OSRM_SNAP_LIMIT_METERS &&
      wpB.distance <= OSRM_SNAP_LIMIT_METERS
    ) {
      result[i] = legSummaryText(leg.distance, leg.duration);
    }
  }
  return result;
}

export const WEATHER_CACHE_MS = 3 * 60 * 60 * 1000;
export const WEATHER_STALE_MS = 6 * 60 * 60 * 1000;

export type WeatherDay = {
  code: number;
  max: number;
  min: number;
};

export type CachedWeather = {
  fetchedAt: number;
  lat: number;
  lng: number;
  days: Record<string, WeatherDay>;
};

export function isWeatherCacheFresh(
  fetchedAt: number,
  nowMs: number,
): boolean {
  return nowMs - fetchedAt < WEATHER_CACHE_MS;
}

export function isWeatherStale(fetchedAt: number, nowMs: number): boolean {
  return nowMs - fetchedAt > WEATHER_STALE_MS;
}

export function weatherAgeLabel(fetchedAt: number, nowMs: number): string {
  const hours = Math.max(1, Math.floor((nowMs - fetchedAt) / 3_600_000));
  return hours === 1 ? "1 hr ago" : `${hours} hr ago`;
}

export function weatherCodeLabel(code: number): string {
  if (code === 0) return "Clear";
  if (code <= 3) return "Cloudy";
  if (code === 45 || code === 48) return "Fog";
  if (code >= 51 && code <= 67) return "Rain";
  if (code >= 71 && code <= 77) return "Snow";
  if (code >= 80 && code <= 82) return "Showers";
  if (code >= 85 && code <= 86) return "Snow";
  if (code >= 95) return "Storm";
  return "Cloudy";
}

export function weatherChipByDate(
  weather: CachedWeather | null,
  startDate: string,
  endDate: string,
): Record<string, string> {
  if (!weather) return {};
  const result: Record<string, string> = {};
  for (const [date, info] of Object.entries(weather.days)) {
    if (date >= startDate && date <= endDate) {
      result[date] = `${Math.round(info.max)}° ${weatherCodeLabel(info.code)}`;
    }
  }
  return result;
}

export const OFFLINE_TILE_LIMIT = 3000;

function lngToTileX(lng: number, zoom: number): number {
  return Math.floor(((lng + 180) / 360) * 2 ** zoom);
}

function latToTileY(lat: number, zoom: number): number {
  const clamped = Math.max(-85, Math.min(85, lat));
  const rad = (clamped * Math.PI) / 180;
  return Math.floor(
    ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) *
      2 ** zoom,
  );
}

/** Counts XYZ tiles covered across [west, south, east, north] for zoom minZoom..maxZoom. */
export function estimateOfflineTiles(
  bounds: [number, number, number, number],
  minZoom: number,
  maxZoom: number,
): number {
  const [west, south, east, north] = bounds;
  let total = 0;
  for (let z = minZoom; z <= maxZoom; z++) {
    const x1 = lngToTileX(west, z);
    const x2 = lngToTileX(east, z);
    const y1 = latToTileY(north, z);
    const y2 = latToTileY(south, z);
    total += (Math.abs(x2 - x1) + 1) * (Math.abs(y2 - y1) + 1);
  }
  return total;
}

export type OfflineAreaPlan =
  | {
      ok: true;
      bounds: [number, number, number, number];
      minZoom: number;
      maxZoom: number;
      estimatedTiles: number;
    }
  | { ok: false; reason: string };

export function offlineAreaForStops(stops: Rows["stops"][]): OfflineAreaPlan {
  const placed = stops.filter(
    (s) => !s.deleted_at && s.lat !== null && s.lng !== null,
  );
  if (placed.length === 0) {
    return {
      ok: false,
      reason: "Add at least one place on the map before saving it offline.",
    };
  }
  const lngs = placed.map((s) => s.lng as number);
  const lats = placed.map((s) => s.lat as number);
  const pad = 0.03;
  const bounds: [number, number, number, number] = [
    Math.max(-180, Math.min(...lngs) - pad),
    Math.max(-85, Math.min(...lats) - pad),
    Math.min(180, Math.max(...lngs) + pad),
    Math.min(85, Math.max(...lats) + pad),
  ];

  const minZoom = 9;
  for (let maxZoom = 14; maxZoom >= 10; maxZoom--) {
    const tiles = estimateOfflineTiles(bounds, minZoom, maxZoom);
    if (tiles <= OFFLINE_TILE_LIMIT) {
      return { ok: true, bounds, minZoom, maxZoom, estimatedTiles: tiles };
    }
  }
  return {
    ok: false,
    reason:
      "The places in this trip are spread too far apart to save within the 3,000-tile limit.",
  };
}
