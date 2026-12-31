import { z } from "zod";
import type { CachedWeather, WeatherDay } from "../core/map";

const HEADERS = { "User-Agent": "TripMate/1.0 (Android)" };

/** One request at a time, at least `gap` ms apart. The free servers require it. */
export function spaced(gap: number) {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(work: () => Promise<T>): Promise<T> => {
    const result = last.then(work);
    last = result
      .catch(() => undefined)
      .then(() => new Promise((done) => setTimeout(done, gap)));
    return result;
  };
}

const searchQueue = spaced(1000);
const routeQueue = spaced(1100);

async function getJson(url: string): Promise<unknown> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 10_000);
  try {
    const response = await fetch(url, {
      headers: HEADERS,
      signal: abort.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

const placesSchema = z.object({
  features: z.array(
    z.object({
      properties: z.object({
        osm_type: z.string(),
        osm_id: z.number(),
        name: z.string().optional(),
        city: z.string().optional(),
        state: z.string().optional(),
        country: z.string().optional(),
      }),
      geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }),
    }),
  ),
});

export type Place = {
  id: string;
  name: string;
  area: string;
  lng: number;
  lat: number;
};

export async function searchPlaces(
  text: string,
  near?: { lat: number; lng: number },
): Promise<Place[]> {
  const query = new URLSearchParams({ q: text, limit: "8", lang: "en" });
  if (near) {
    query.set("lat", near.lat.toFixed(2));
    query.set("lon", near.lng.toFixed(2));
  }
  const json = await searchQueue(() =>
    getJson(`https://photon.komoot.io/api/?${query}`),
  );
  return placesSchema
    .parse(json)
    .features.flatMap(({ properties: p, geometry }) =>
      p.name
        ? [
            {
              id: `${p.osm_type}${p.osm_id}`,
              name: p.name,
              area: [p.city, p.state, p.country].filter(Boolean).join(", "),
              lng: geometry.coordinates[0],
              lat: geometry.coordinates[1],
            },
          ]
        : [],
    );
}

const routeLegSchema = z.object({
  distance: z.number(),
  duration: z.number(),
});

const waypointSchema = z.object({
  distance: z.number(),
});

export const storedRouteSchema = z.object({
  distance: z.number(),
  duration: z.number(),
  legs: z.array(routeLegSchema),
  waypoints: z.array(waypointSchema).default([]),
  geometry: z.object({
    type: z.literal("LineString"),
    coordinates: z.array(z.tuple([z.number(), z.number()])),
  }),
});

const routeSchema = z.object({
  code: z.literal("Ok"),
  waypoints: z.array(waypointSchema),
  routes: z
    .array(
      z.object({
        distance: z.number(),
        duration: z.number(),
        legs: z.array(routeLegSchema),
        geometry: z.object({
          type: z.literal("LineString"),
          coordinates: z.array(z.tuple([z.number(), z.number()])),
        }),
      }),
    )
    .min(1),
});

export type Route = z.infer<typeof storedRouteSchema>; // metres, seconds

export async function fetchRoute(
  points: { lat: number; lng: number }[],
): Promise<Route> {
  const path = points
    .map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`)
    .join(";");
  const url = `https://router.project-osrm.org/route/v1/driving/${path}?overview=simplified&geometries=geojson`;
  const parsed = routeSchema.parse(await routeQueue(() => getJson(url)));
  return {
    ...parsed.routes[0],
    waypoints: parsed.waypoints,
  };
}

const weatherQueue = spaced(1000);

const openMeteoSchema = z.object({
  daily: z.object({
    time: z.array(z.iso.date()),
    weather_code: z.array(z.number()),
    temperature_2m_max: z.array(z.number()),
    temperature_2m_min: z.array(z.number()),
  }),
});

export const cachedWeatherSchema = z.object({
  fetchedAt: z.number(),
  lat: z.number(),
  lng: z.number(),
  days: z.record(
    z.iso.date(),
    z.object({
      code: z.number(),
      max: z.number(),
      min: z.number(),
    }),
  ),
});

export async function fetchWeather(
  lat: number,
  lng: number,
): Promise<CachedWeather> {
  const query = new URLSearchParams({
    latitude: lat.toFixed(3),
    longitude: lng.toFixed(3),
    daily: "weather_code,temperature_2m_max,temperature_2m_min",
    timezone: "auto",
    forecast_days: "16",
  });
  const json = await weatherQueue(() =>
    getJson(`https://api.open-meteo.com/v1/forecast?${query}`),
  );
  const parsed = openMeteoSchema.parse(json).daily;
  const days: Record<string, WeatherDay> = {};
  for (let i = 0; i < parsed.time.length; i++) {
    const date = parsed.time[i];
    const code = parsed.weather_code[i];
    const max = parsed.temperature_2m_max[i];
    const min = parsed.temperature_2m_min[i];
    if (
      date !== undefined &&
      code !== undefined &&
      max !== undefined &&
      min !== undefined
    ) {
      days[date] = { code, max, min };
    }
  }
  return {
    fetchedAt: Date.now(),
    lat,
    lng,
    days,
  };
}
