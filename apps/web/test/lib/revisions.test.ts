import type { ApiRevision } from "@tectonic/shared";
import { describe, expect, it } from "vitest";
import { changesBetween, revisionLines, type RevisionState } from "../../src/lib/revisions.js";

const state: RevisionState = {
  time: "2026-10-12T04:38:12.000Z",
  latitude: 0,
  longitude: 0,
  depthKm: 10,
  depthType: "from location",
  mag: 4.9,
  magType: "mb",
  status: "automatic",
};
const rev = (over: Partial<ApiRevision>): ApiRevision => ({
  lineage: "us1",
  source: "feed",
  mergedFrom: null,
  supersededUpdated: "2026-10-12T05:00:00.000Z",
  byUpdated: "2026-10-12T06:00:00.000Z",
  seenAt: "2026-10-12T06:01:00.000Z",
  ...state,
  ...over,
});

describe("revision lines (D-023)", () => {
  it("names each changed field, and nothing when nothing tracked changed", () => {
    expect(changesBetween(state, state)).toEqual([]);
    expect(
      changesBetween(state, {
        time: "2026-10-12T04:38:10.500Z",
        latitude: 0.1,
        longitude: 0,
        depthKm: null,
        depthType: null,
        mag: null,
        magType: null,
        status: null,
      }),
    ).toEqual([
      "mb 4.9 → M —",
      "depth 10.0 → — km",
      "epicentre moved 11.1 km",
      "origin time -1.5 s",
      "automatic → —",
    ]);
    expect(
      changesBetween(
        { ...state, depthKm: null, status: null },
        { ...state, time: "2026-10-12T04:38:14.000Z" },
      ),
    ).toEqual(["depth — → 10.0 km", "origin time +2.0 s", "— → automatic"]);
  });

  it("labels the source, and compares each revision with the next state of its own event", () => {
    const lines = revisionLines(
      [
        rev({ source: "detail", byUpdated: "2026-10-12T06:00:00.000Z" }),
        rev({ source: "backfill", mag: 5.0, byUpdated: "2026-10-12T07:00:00.000Z" }),
      ],
      { ...state, mag: 5.0 },
      "utc",
    );
    expect(lines).toEqual([
      "2026-10-12 06:00 UTC · mb 4.9 → mb 5.0 · detail document",
      "2026-10-12 07:00 UTC · backfill",
    ]);
  });

  it("keeps a merged event's chain apart and shows the merge as its last values", () => {
    const lines = revisionLines(
      [
        rev({ lineage: "ci100", mag: 3.1, magType: "ml", byUpdated: "2026-10-12T06:00:00.000Z" }),
        rev({ mag: 3.6, magType: "mb", byUpdated: "2026-10-12T06:30:00.000Z" }),
        rev({
          lineage: "ci100",
          mergedFrom: "ci100",
          mag: 3.3,
          magType: "ml",
          depthKm: null,
          status: null,
          byUpdated: "2026-10-12T08:00:00.000Z",
        }),
        rev({ mag: 3.5, magType: "mb", byUpdated: "2026-10-12T08:00:00.000Z" }),
      ],
      { ...state, mag: 3.4, magType: "mww" },
      "utc",
    );
    expect(lines).toEqual([
      "2026-10-12 06:00 UTC · ml 3.1 → ml 3.3 · depth 10.0 → — km · automatic → —",
      "2026-10-12 06:30 UTC · mb 3.6 → mb 3.5",
      "2026-10-12 08:00 UTC · merged from ci100 · ml 3.3 · depth — km",
      "2026-10-12 08:00 UTC · mb 3.5 → mww 3.4",
    ]);
    expect(revisionLines([rev({ lineage: "x", mergedFrom: "x" })], state, "utc")).toEqual([
      "2026-10-12 06:00 UTC · merged from x · mb 4.9 · depth 10.0 km · automatic",
    ]);
  });
});
