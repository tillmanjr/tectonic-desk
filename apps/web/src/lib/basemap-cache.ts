import { boxesOverlap, isMyRegionId, type ApiRegion, type BBox } from "@tectonic/shared";
import type { ApiClient } from "./api.js";
import type { FeatureCollection, MultiLineString } from "geojson";
import {
  loadGlobeLand,
  loadWorld,
  regionBasemap,
  stateLines,
  worldBasemap,
  type Basemap,
  type Topo,
} from "./geo.js";

const pending = new Map<string, Promise<Basemap>>();
/** The box the served `wc-states` outlines are clipped to (the West Coast preset's). */
const WC_OUTLINES: BBox = { minLon: -136, minLat: 27, maxLon: -104, maxLat: 53 };

/** One load per key, shared while in flight; a failed load is forgotten so the next call retries. */
function cached(key: string, make: () => Promise<Basemap>): Promise<Basemap> {
  const hit = pending.get(key);
  if (hit !== undefined) return hit;
  const p = make();
  pending.set(key, p);
  p.catch(() => pending.delete(key));
  return p;
}

/** The world land and borders, fetched once and shared by the maps, the thumbnails and the aurora pair. */
export function loadWorldBasemap(): Promise<Basemap> {
  return cached("world", async () => worldBasemap(await loadWorld()));
}

/**
 * The basemap for a region, fetched once per key (`world` for regions without a bbox) and shared
 * while in flight, so the map and the thumbnails read one copy.
 */
export function loadBasemapFor(api: ApiClient, region: ApiRegion): Promise<Basemap> {
  if (region.bbox === null) return loadWorldBasemap();
  if (isMyRegionId(region.id)) {
    // The world's 50 m land and countries, plus the state lines wherever the box reaches them.
    if (!boxesOverlap(region.bbox, WC_OUTLINES)) return loadWorldBasemap();
    return cached("world+wc", async () => {
      const [world, states] = await Promise.all([loadWorldBasemap(), api.geo("wc-states")]);
      const borders: MultiLineString = {
        type: "MultiLineString",
        coordinates: [...world.borders.coordinates, ...stateLines(states as Topo).coordinates],
      };
      return { land: world.land, borders };
    });
  }
  return cached(region.id, async () => {
    // The API serves one set of regional outlines, clipped to the West Coast preset.
    const [land, states] = await Promise.all([api.geo("wc-land"), api.geo("wc-states")]);
    return regionBasemap(land as Topo, states as Topo);
  });
}

let globe: Promise<FeatureCollection> | null = null;
/** The centre globe's schematic land, fetched once; a failed load is forgotten so the next call retries. */
export function loadGlobeLandOnce(): Promise<FeatureCollection> {
  if (globe !== null) return globe;
  const p = loadGlobeLand();
  globe = p;
  p.catch(() => {
    globe = null;
  });
  return p;
}

/** Drops the cache; for tests. */
export function resetBasemapCache(): void {
  pending.clear();
  globe = null;
}
