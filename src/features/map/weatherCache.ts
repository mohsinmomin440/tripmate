import { useEffect, useState } from "react";
import {
  isWeatherCacheFresh,
  isWeatherStale,
  searchBiasForTrip,
  weatherAgeLabel,
  weatherChipByDate,
  type CachedWeather,
} from "../../core/map";
import type { Rows } from "../../core/rows";
import type { Store } from "../../data/store";
import { cachedWeatherSchema, fetchWeather } from "../../lib/mapServices";

function readCachedWeather(store: Store, tripId: string): CachedWeather | null {
  const raw = store.getMeta(`weather:${tripId}`);
  if (!raw) return null;
  try {
    const parsed = cachedWeatherSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function useTripWeather(
  store: Store,
  trip: Rows["trips"],
  stops: Rows["stops"][],
): {
  weatherByDate: Record<string, string>;
  staleNotice: string | null;
} {
  const anchor = searchBiasForTrip(stops);
  const anchorLat = anchor?.lat ?? null;
  const anchorLng = anchor?.lng ?? null;

  const cached = readCachedWeather(store, trip.id);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const isFresh = cached ? isWeatherCacheFresh(cached.fetchedAt, nowMs) : false;

  useEffect(() => {
    if (anchorLat === null || anchorLng === null || isFresh) return;
    let cancelled = false;
    fetchWeather(anchorLat, anchorLng)
      .then((next) => {
        if (cancelled) return;
        store.batch(() => {
          store.setMeta(`weather:${trip.id}`, JSON.stringify(next));
        });
        setNowMs(Date.now());
      })
      .catch(() => {
        // Weather is optional; keep cached data when offline.
      });
    return () => {
      cancelled = true;
    };
  }, [anchorLat, anchorLng, isFresh, store, trip.id]);

  const weatherByDate = weatherChipByDate(cached, trip.start_date, trip.end_date);
  const hasForecast = Object.keys(weatherByDate).length > 0;
  const staleNotice =
    cached && hasForecast && isWeatherStale(cached.fetchedAt, nowMs)
      ? `Weather updated ${weatherAgeLabel(cached.fetchedAt, nowMs)}`
      : null;

  return { weatherByDate, staleNotice };
}
