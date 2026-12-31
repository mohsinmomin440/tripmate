import { useEffect, useState } from "react";
import {
  isRouteWithinSnapLimit,
  routeCacheKey,
  straightLineGeoJson,
  type LatLng,
} from "../../core/map";
import type { Store } from "../../data/store";
import {
  fetchRoute,
  storedRouteSchema,
  type Route,
} from "../../lib/mapServices";

export type RouteResult = {
  route: Route | null;
  solidLine: GeoJSON.LineString | null;
  dashedLine: GeoJSON.LineString | null;
  loading: boolean;
  statusText: string | null;
  unavailable: boolean;
};

export function readCachedRoute(
  store: Store,
  points: LatLng[],
): Route | null {
  if (points.length < 2 || points.length > 25) return null;
  const raw = store.getMeta(routeCacheKey(points));
  if (!raw) return null;
  try {
    const parsed = storedRouteSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function useDayRoute(
  store: Store,
  points: LatLng[],
  fetchWhenMissing: boolean,
): RouteResult {
  const key = points.length >= 2 ? routeCacheKey(points) : "";
  const [fetched, setFetched] = useState<{ key: string; route: Route } | null>(
    null,
  );
  const [failedKey, setFailedKey] = useState<string | null>(null);

  const tooMany = points.length > 25;
  const canRoute = points.length >= 2 && points.length <= 25;
  const cached = canRoute ? readCachedRoute(store, points) : null;
  const activeRoute =
    cached ?? (fetched && fetched.key === key ? fetched.route : null);
  const hasCachedOrFetched = Boolean(activeRoute);

  useEffect(() => {
    if (!fetchWhenMissing || !canRoute || hasCachedOrFetched || !key) return;
    let cancelled = false;

    fetchRoute(points)
      .then((route) => {
        if (cancelled) return;
        store.batch(() => {
          store.setMeta(key, JSON.stringify(route));
        });
        setFailedKey((prev) => (prev === key ? null : prev));
        setFetched({ key, route });
      })
      .catch(() => {
        if (cancelled) return;
        setFailedKey(key);
      });

    return () => {
      cancelled = true;
    };
    // `key` encodes exact point coordinates cleanly without array identity churn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchWhenMissing, canRoute, hasCachedOrFetched, key, store]);

  if (tooMany) {
    return {
      route: null,
      solidLine: null,
      dashedLine: straightLineGeoJson(points),
      loading: false,
      statusText: "Route not available for more than 25 stops",
      unavailable: true,
    };
  }

  if (!canRoute) {
    return {
      route: null,
      solidLine: null,
      dashedLine: null,
      loading: false,
      statusText: null,
      unavailable: false,
    };
  }

  if (activeRoute) {
    const withinSnap = isRouteWithinSnapLimit(activeRoute.waypoints);
    if (!withinSnap) {
      return {
        route: activeRoute,
        solidLine: null,
        dashedLine: straightLineGeoJson(points),
        loading: false,
        statusText: "Route not available",
        unavailable: true,
      };
    }
    return {
      route: activeRoute,
      solidLine: activeRoute.geometry,
      dashedLine: null,
      loading: false,
      statusText: null,
      unavailable: false,
    };
  }

  if (failedKey === key) {
    return {
      route: null,
      solidLine: null,
      dashedLine: straightLineGeoJson(points),
      loading: false,
      statusText: "Route not available",
      unavailable: true,
    };
  }

  if (fetchWhenMissing) {
    return {
      route: null,
      solidLine: null,
      dashedLine: null,
      loading: true,
      statusText: "Finding driving route…",
      unavailable: false,
    };
  }

  return {
    route: null,
    solidLine: null,
    dashedLine: null,
    loading: false,
    statusText: null,
    unavailable: false,
  };
}
