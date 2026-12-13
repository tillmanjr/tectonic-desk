import { afterEach, describe, expect, it, vi } from "vitest";
import {
  loadBasemapFor,
  loadGlobeLandOnce,
  resetBasemapCache,
} from "../../src/lib/basemap-cache.js";
import { fakeApi } from "../support/api.js";
import { GLOBAL, WC } from "../support/events.js";
import { stubWorld } from "../support/world.js";

describe("basemap cache", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetBasemapCache();
  });

  it("fetches each basemap once, sharing the in-flight promise, until reset", async () => {
    stubWorld();
    const api = fakeApi();
    const [a, b] = await Promise.all([loadBasemapFor(api, GLOBAL), loadBasemapFor(api, GLOBAL)]);
    expect(a).toBe(b);
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
    const r1 = await loadBasemapFor(api, WC);
    const r2 = await loadBasemapFor(api, WC);
    expect(r1).toBe(r2);
    expect(vi.mocked(api.geo).mock.calls.filter(([n]) => n === "wc-land")).toHaveLength(1);
    resetBasemapCache();
    await loadBasemapFor(api, GLOBAL);
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2);
  });

  it("#21 #22 gives a custom box the world basemap, with West Coast states where it overlaps", async () => {
    stubWorld();
    const api = fakeApi();
    const world = await loadBasemapFor(api, GLOBAL);
    const far = {
      ...WC,
      id: "my-a" as const,
      bbox: { minLon: 170, minLat: -40, maxLon: -170, maxLat: -14 },
    };
    expect(await loadBasemapFor(api, far)).toBe(world);
    expect(api.geo).not.toHaveBeenCalled();
    const near = {
      ...WC,
      id: "my-b" as const,
      bbox: { minLon: -128, minLat: 40, maxLon: -119, maxLat: 50 },
    };
    const both = await loadBasemapFor(api, near);
    expect(both.land).toBe(world.land);
    expect(both).not.toBe(world);
    expect(both.borders.type).toBe("MultiLineString");
    expect(vi.mocked(api.geo).mock.calls.map(([n]) => n)).toEqual(["wc-states"]);
    const near2 = { ...near, id: "my-c" as const };
    expect(await loadBasemapFor(api, near2)).toBe(both);
  });

  it("forgets a failed load so the next call retries", async () => {
    stubWorld(false);
    const api = fakeApi();
    await expect(loadBasemapFor(api, GLOBAL)).rejects.toThrow("503");
    stubWorld();
    await expect(loadBasemapFor(api, GLOBAL)).resolves.toBeDefined();
  });

  it("loads the centre globe's land once, and again after a failure", async () => {
    stubWorld(false);
    await expect(loadGlobeLandOnce()).rejects.toThrow("globe land: HTTP 503");
    stubWorld();
    const [a, b] = await Promise.all([loadGlobeLandOnce(), loadGlobeLandOnce()]);
    expect(a).toBe(b);
    expect(a.type).toBe("FeatureCollection");
    expect(vi.mocked(fetch).mock.calls[0]?.[0]).toEqual(expect.stringContaining("land-110m"));
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
  });
});
