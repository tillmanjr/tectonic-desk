import { describe, expect, it } from "vitest";
import {
  boxesOverlap,
  inBox,
  isMyRegionId,
  lonSpan,
  myRegionErrors,
  type BBox,
  type MyRegionDraft,
} from "../src/index.js";

const box = (minLon: number, minLat: number, maxLon: number, maxLat: number): BBox => ({
  minLon,
  minLat,
  maxLon,
  maxLat,
});
const draft = (over: Partial<MyRegionDraft> = {}): MyRegionDraft => ({
  name: "Arc",
  bbox: box(-74, -40, -69, -34),
  content: "everything",
  minMag: 2.5,
  days: 30,
  faults: { mode: "all" },
  volcanoes: { mode: "all" },
  ...over,
});

describe("box geometry", () => {
  it("measures longitude span, wrapping across the antimeridian", () => {
    expect(lonSpan(box(-74, 0, -69, 1))).toBe(5);
    expect(lonSpan(box(170, 0, -170, 1))).toBe(20);
  });

  it("tests points against plain and wrapping boxes", () => {
    expect(inBox(-70, -35, box(-74, -40, -69, -34))).toBe(true);
    expect(inBox(-60, -35, box(-74, -40, -69, -34))).toBe(false);
    expect(inBox(-70, -30, box(-74, -40, -69, -34))).toBe(false);
    expect(inBox(179, -20, box(170, -40, -170, -14))).toBe(true);
    expect(inBox(-175, -20, box(170, -40, -170, -14))).toBe(true);
    expect(inBox(0, -20, box(170, -40, -170, -14))).toBe(false);
  });

  it("finds overlap between boxes, either of which may wrap", () => {
    const wc = box(-127, 30, -104, 49);
    expect(boxesOverlap(box(-128, 40, -119, 50), wc)).toBe(true);
    expect(boxesOverlap(box(-100, 40, -90, 50), wc)).toBe(false);
    expect(boxesOverlap(box(-128, 50, -119, 60), wc)).toBe(false);
    // One box inside the other, in both orders.
    expect(boxesOverlap(box(-120, 35, -119, 36), wc)).toBe(true);
    expect(boxesOverlap(wc, box(-120, 35, -119, 36))).toBe(true);
    expect(boxesOverlap(box(170, -40, -170, -14), box(-175, -30, -172, -20))).toBe(true);
    expect(boxesOverlap(box(170, -40, -170, -14), box(0, -30, 10, -20))).toBe(false);
  });
});

describe("my-region validation", () => {
  it("recognises my- ids", () => {
    expect(isMyRegionId("my-abc123")).toBe(true);
    expect(isMyRegionId("my-")).toBe(false);
    expect(isMyRegionId("wc")).toBe(false);
  });

  it("accepts a valid draft and a wrapping box", () => {
    expect(myRegionErrors(draft())).toEqual({});
    expect(myRegionErrors(draft({ bbox: box(170, -40, -170, -14) }))).toEqual({});
  });

  it("names each bad field", () => {
    expect(myRegionErrors(draft({ name: "  " }))).toEqual({ name: "Give the region a name." });
    expect(myRegionErrors(draft({ bbox: box(-181, -40, 181, -34) }))).toEqual({
      w: "West must be between −180 and 180.",
      e: "East must be between −180 and 180.",
    });
    expect(myRegionErrors(draft({ bbox: box(-74, -91, -69, 95) }))).toEqual({
      s: "South must be between −90 and 90.",
      n: "North must be between −90 and 90.",
    });
    expect(myRegionErrors(draft({ bbox: box(-74, -30, -69, -34) }))).toEqual({
      s: "South must be less than North.",
    });
    expect(myRegionErrors(draft({ bbox: box(-74, -40, -74, -34) }))).toEqual({
      e: "East and West can't be equal.",
    });
    expect(myRegionErrors(draft({ bbox: box(Number.NaN, -40, -69, -34) }))).toEqual({
      w: "West must be between −180 and 180.",
    });
    expect(myRegionErrors(draft({ minMag: 11, days: 0 }))).toEqual({
      mag: "Magnitude floor must be between −2 and 10.",
      days: "The window must be a whole number of days, at least 1.",
    });
  });

  it("checks the magnitude and window only when the region shows earthquakes", () => {
    expect(myRegionErrors(draft({ content: "volcanoes", minMag: 11, days: 0 }))).toEqual({});
  });

  it("requires a choice when restricting to faults or volcanoes", () => {
    expect(myRegionErrors(draft({ faults: { mode: "near", ids: [], km: 10 } }))).toEqual({
      faults: "Choose at least one fault, or pick All in the box.",
    });
    expect(myRegionErrors(draft({ faults: { mode: "near", ids: ["6"], km: 0 } }))).toEqual({
      km: "Distance must be between 1 and 100 km.",
    });
    expect(myRegionErrors(draft({ volcanoes: { mode: "chosen", ids: [] } }))).toEqual({
      volcanoes: "Choose at least one volcano, or pick All in the box.",
    });
    expect(
      myRegionErrors(draft({ content: "volcanoes", faults: { mode: "near", ids: [], km: 10 } })),
    ).toEqual({});
    expect(
      myRegionErrors(draft({ content: "earthquakes", volcanoes: { mode: "chosen", ids: [] } })),
    ).toEqual({});
  });
});
