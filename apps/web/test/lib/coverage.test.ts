import type { ApiCoverageSpan } from "@tectonic/shared";
import { describe, expect, it, vi } from "vitest";
import {
  completeFrom,
  coverageNote,
  loadCoverageOnce,
  resetCoverageCache,
} from "../../src/lib/coverage.js";
import { fakeApi } from "../support/api.js";

const span = (over: Partial<ApiCoverageSpan>): ApiCoverageSpan => ({
  from: "2016-10-01T00:00:00.000Z",
  to: "2026-09-01T00:00:00.000Z",
  minMag: 2.5,
  bbox: null,
  events: 1,
  windows: 1,
  ...over,
});
const box = { minLon: -74, minLat: -40, maxLon: -69, maxLat: -34 };

describe("completeFrom", () => {
  it("#25 takes the start of the newest unbroken run of spans covering the box at the floor", () => {
    const spans = [
      span({ from: "1990-01-01T00:00:00.000Z", to: "2000-01-01T00:00:00.000Z" }),
      span({ from: "2005-01-01T00:00:00.000Z", to: "2016-10-01T00:00:00.000Z" }),
      span({}),
    ];
    expect(completeFrom(spans, box, 2.5)).toBe("2005-01-01");
    expect(completeFrom(spans, box, 4)).toBe("2005-01-01");
  });
  it("counts a span for this exact box, and one with no floor, but not another box's or a higher floor", () => {
    expect(completeFrom([span({ bbox: "-74,-40,-69,-34", minMag: null })], box, 1)).toBe(
      "2016-10-01",
    );
    expect(completeFrom([span({ bbox: "-136,27,-104,53" })], box, 2.5)).toBeNull();
    expect(completeFrom([span({})], box, 1)).toBeNull();
    expect(completeFrom([], box, 2.5)).toBeNull();
    // No box: the worldwide spans only.
    expect(completeFrom([span({ bbox: "-74,-40,-69,-34" }), span({})], null, 2.5)).toBe(
      "2016-10-01",
    );
  });
});

describe("coverageNote", () => {
  it("says nothing when the window starts inside the complete run", () => {
    expect(coverageNote("2016-10-01", "2020-01-01", 2.5)).toBeNull();
  });
  it("names the start when the window reaches back past it", () => {
    expect(coverageNote("2016-10-01", "1990-01-01", 2.5)).toBe(
      "Complete at M2.5+ from 2016-10-01 in this box; earlier events may be missing.",
    );
  });
  it("says so when nothing was backfilled at the floor", () => {
    expect(coverageNote(null, "2026-01-01", 1)).toBe(
      "Not backfilled at M1+ in this box; only what the live feed (M2.5+) has kept.",
    );
  });
});

describe("loadCoverageOnce", () => {
  it("fetches once, and again after a failure", async () => {
    resetCoverageCache();
    const api = fakeApi();
    vi.mocked(api.coverage).mockRejectedValueOnce(new Error("down"));
    await expect(loadCoverageOnce(api)).rejects.toThrow("down");
    const [a, b] = await Promise.all([loadCoverageOnce(api), loadCoverageOnce(api)]);
    expect(a).toBe(b);
    expect(api.coverage).toHaveBeenCalledTimes(2);
    resetCoverageCache();
  });
});
