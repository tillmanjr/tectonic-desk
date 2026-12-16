import { describe, expect, it, vi } from "vitest";
import {
  faultFeatures,
  faultLabel,
  faultsInBox,
  loadFaultFeatures,
  resetFaultCache,
} from "../../src/lib/faults.js";
import { kmToTrace, nearFaults } from "../../src/lib/near-faults.js";
import { fakeApi } from "../support/api.js";
import { faultsTopology } from "../support/faults.js";

const features = faultFeatures(faultsTopology);
const hayward = features.filter((f) => f.properties.id === "55-c");

describe("kmToTrace", () => {
  it("measures epicentre to the nearest point of a trace, not just its vertices", () => {
    // Midway along the Hayward segment (−122.1, 37.6)–(−122.0, 37.5): on the trace.
    expect(kmToTrace(-122.05, 37.55, hayward)).toBeCloseTo(0, 3);
    // 0.1° due north of the north end: about 11 km.
    expect(kmToTrace(-122.1, 37.7, hayward)).toBeCloseTo(11.1, 0);
    expect(kmToTrace(0, 0, [])).toBe(Infinity);
  });
  it("copes with a zero-length segment", () => {
    const dot = [
      {
        ...hayward[0],
        geometry: {
          type: "MultiLineString",
          coordinates: [
            [
              [-122, 37],
              [-122, 37],
            ],
          ],
        },
      },
    ] as typeof hayward;
    expect(kmToTrace(-122, 37.1, dot)).toBeCloseTo(11.1, 0);
  });
});

describe("nearFaults", () => {
  it("#12 keeps epicentres within the distance of a chosen trace", () => {
    const near = nearFaults(hayward, 10);
    expect(near(-122.05, 37.55)).toBe(true);
    expect(near(-122.9, 37.1)).toBe(false);
    expect(near(-122.1, 37.7)).toBe(false);
    expect(nearFaults(hayward, 12)(-122.1, 37.7)).toBe(true);
  });
});

describe("fault listing", () => {
  it("#10 lists the traces that reach into a box, labelled by name and section", () => {
    const bay = { minLon: -123, minLat: 37, maxLon: -121, maxLat: 38.5 };
    expect(faultsInBox(features, bay).map((f) => faultLabel(f.properties))).toEqual([
      "Hayward fault zone · Southern Hayward section",
      "Pleasanton fault",
    ]);
    // A box that only a segment crosses, with no vertex inside, still finds it.
    const sliver = { minLon: -119.6, minLat: 35.4, maxLon: -119.4, maxLat: 35.6 };
    expect(faultsInBox(features, sliver)).toHaveLength(1);
    expect(faultsInBox(features, { minLon: 0, minLat: 0, maxLon: 1, maxLat: 1 })).toEqual([]);
  });

  it("loads the fault file once, and again after a failure", async () => {
    const api = fakeApi();
    vi.mocked(api.geo).mockRejectedValueOnce(new Error("down"));
    await expect(loadFaultFeatures(api)).rejects.toThrow("down");
    const [a, b] = await Promise.all([loadFaultFeatures(api), loadFaultFeatures(api)]);
    expect(a).toBe(b);
    expect(vi.mocked(api.geo)).toHaveBeenCalledTimes(2);
    resetFaultCache();
    await loadFaultFeatures(api);
    expect(vi.mocked(api.geo)).toHaveBeenCalledTimes(3);
  });
});
