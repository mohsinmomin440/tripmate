import { OfflineManager, type OfflinePackStatus } from "@maplibre/maplibre-react-native";
import { useEffect, useState } from "react";
import { OFFLINE_TILE_LIMIT } from "../../core/map";

const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

export type TripOfflineState = {
  ready: boolean;
  downloading: boolean;
  progressPct: number;
  completedTiles: number;
  completedBytes: number;
  packId: string | null;
  error: string | null;
};

const INITIAL_OFFLINE: TripOfflineState = {
  ready: false,
  downloading: false,
  progressPct: 0,
  completedTiles: 0,
  completedBytes: 0,
  packId: null,
  error: null,
};

let limitConfigured = false;
function ensureTileLimit() {
  if (limitConfigured) return;
  limitConfigured = true;
  try {
    OfflineManager.setTileCountLimit(OFFLINE_TILE_LIMIT);
  } catch {
    // Ignore on platforms where native OfflineManager is unavailable.
  }
}

export function useTripOfflineMap(tripId: string, tripName: string) {
  const [state, setState] = useState<TripOfflineState>(INITIAL_OFFLINE);
  const [refreshNonce, setRefreshNonce] = useState(0);

  useEffect(() => {
    ensureTileLimit();
    let cancelled = false;
    let activeId: string | null = null;

    async function inspectPacks() {
      try {
        const packs = await OfflineManager.getPacks();
        if (cancelled) return;
        const match = packs.find((p) => p.metadata?.tripId === tripId);
        if (!match) {
          setState(INITIAL_OFFLINE);
          return;
        }
        activeId = match.id;
        const status: OfflinePackStatus = await match.status();
        if (cancelled) return;
        setState({
          ready: status.state === "complete",
          downloading: status.state === "active",
          progressPct: Math.round(status.percentage),
          completedTiles: status.completedTileCount,
          completedBytes: status.completedTileSize,
          packId: match.id,
          error: null,
        });
      } catch {
        // Ignore if native OfflineManager has no packs yet.
      }
    }

    void inspectPacks();
    return () => {
      cancelled = true;
      if (activeId) {
        try {
          OfflineManager.removeListener(activeId);
        } catch {
          // Ignore listener removal errors.
        }
      }
    };
  }, [tripId, refreshNonce]);

  async function download(
    bounds: [number, number, number, number],
    minZoom: number,
    maxZoom: number,
  ) {
    ensureTileLimit();
    setState((prev) => ({
      ...prev,
      downloading: true,
      progressPct: 0,
      error: null,
    }));
    try {
      const existing = await OfflineManager.getPacks();
      for (const p of existing) {
        if (p.metadata?.tripId === tripId) {
          await OfflineManager.deletePack(p.id);
        }
      }
      const pack = await OfflineManager.createPack(
        {
          mapStyle: STYLE_URL,
          bounds,
          minZoom,
          maxZoom,
          metadata: { tripId, tripName },
        },
        (offlinePack, status) => {
          setState({
            ready: status.state === "complete",
            downloading: status.state === "active",
            progressPct: Math.round(status.percentage),
            completedTiles: status.completedTileCount,
            completedBytes: status.completedTileSize,
            packId: offlinePack.id,
            error: null,
          });
        },
        (_offlinePack, err) => {
          setState((prev) => ({
            ...prev,
            downloading: false,
            error: err.message || "Offline download failed.",
          }));
        },
      );
      setState((prev) => ({ ...prev, packId: pack.id }));
    } catch (err) {
      setState((prev) => ({
        ...prev,
        downloading: false,
        error:
          err instanceof Error
            ? err.message
            : "Could not start offline map download.",
      }));
    }
  }

  async function remove() {
    if (!state.packId) return;
    try {
      OfflineManager.removeListener(state.packId);
      await OfflineManager.deletePack(state.packId);
    } finally {
      setState(INITIAL_OFFLINE);
      setRefreshNonce((n) => n + 1);
    }
  }

  return { offlineState: state, download, remove };
}
