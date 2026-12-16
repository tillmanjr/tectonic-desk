import { geoArea, geoNaturalEarth1 } from "d3-geo";
import { describe, expect, it } from "vitest";
import { boxFromPoints, boxRing, moveCorner } from "../../src/lib/box-draw.js";
import { createRegionDraft } from "../../src/lib/region-draft.js";

// Centred on 150°E, as the global map is: 170°E lies left of 170°W on screen.
const pacific = geoNaturalEarth1().rotate([-150, 0]);
const box = { minLon: -74, minLat: -40, maxLon: -69, maxLat: -34 };

describe("boxFromPoints", () => {
  it("takes west from the point further left on the map, and rounds to 0.1°", () => {
    expect(boxFromPoints(pacific, [-69.04, -34.01], [-74.02, -40.06])).toEqual({
      minLon: -74,
      minLat: -40.1,
      maxLon: -69,
      maxLat: -34,
    });
  });
  it("#2 #3 draws across the antimeridian when the drag crosses it on screen", () => {
    expect(boxFromPoints(pacific, [170, -40], [-170, -14])).toEqual({
      minLon: 170,
      minLat: -40,
      maxLon: -170,
      maxLat: -14,
    });
  });
  it("falls back to longitude order where a point will not project", () => {
    const none = Object.assign(() => null, {}) as unknown as typeof pacific;
    expect(boxFromPoints(none, [10, 1], [5, 2])).toEqual({
      minLon: 5,
      minLat: 1,
      maxLon: 10,
      maxLat: 2,
    });
  });
});

describe("moveCorner", () => {
  it("moves one corner, keeping south below north", () => {
    expect(moveCorner(box, "ne", [-68, -33])).toEqual({ ...box, maxLon: -68, maxLat: -33 });
    expect(moveCorner(box, "sw", [-75, -41])).toEqual({ ...box, minLon: -75, minLat: -41 });
    expect(moveCorner(box, "nw", [-73, -45])).toEqual({
      minLon: -73,
      minLat: -45,
      maxLon: -69,
      maxLat: -40,
    });
    expect(moveCorner(box, "se", [-70.04, -30])).toEqual({
      minLon: -74,
      minLat: -34,
      maxLon: -70,
      maxLat: -30,
    });
  });
});

describe("boxRing", () => {
  it("winds clockwise, so d3 fills the box and not the rest of the sphere", () => {
    const area = (b: typeof box) => geoArea({ type: "Polygon", coordinates: [boxRing(b)] });
    expect(area(box)).toBeLessThan(0.1);
    expect(area({ minLon: 170, minLat: -40, maxLon: -170, maxLat: -14 })).toBeLessThan(0.2);
  });
  it("closes a ring along the edges, east past 180° for a crossing box", () => {
    const ring = boxRing({ minLon: 170, minLat: -40, maxLon: -170, maxLat: -14 }, 2);
    expect(ring[0]).toEqual([170, -40]);
    expect(ring.at(-1)).toEqual([170, -40]);
    expect(ring).toContainEqual([190, -40]);
    expect(ring).toContainEqual([180, -14]);
  });
});

describe("createRegionDraft", () => {
  it("holds the box being drawn, or null", () => {
    const d = createRegionDraft();
    expect(d.box.value).toBeNull();
    d.set(box);
    expect(d.box.value).toEqual(box);
    d.set(null);
    expect(d.box.value).toBeNull();
  });
});
