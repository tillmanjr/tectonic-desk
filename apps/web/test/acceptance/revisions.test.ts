// Acceptance tests for revision history (docs/superpowers/specs/2026-12-15-revision-history-design.md).
// Each test names the scenario numbers it covers (T: depth type in the history).
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import type { ApiEvent, ApiEventDetail, ApiRevision } from "@tectonic/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, provide } from "vue";
import { createMemoryHistory, RouterView } from "vue-router";
import type { ApiClient } from "../../src/lib/api.js";
import { createClock } from "../../src/lib/clock.js";
import { resetCoverageCache } from "../../src/lib/coverage.js";
import { resetFaultCache } from "../../src/lib/faults.js";
import { API, CLOCK, MARKS, MY_REGIONS, SETTINGS, THEME } from "../../src/lib/keys.js";
import { createMarks } from "../../src/lib/marks.js";
import { createMyRegions } from "../../src/lib/my-regions.js";
import { createSettings } from "../../src/lib/settings.js";
import { createAppRouter } from "../../src/router.js";
import { fakeApi, listOf } from "../support/api.js";
import { stubCanvas } from "../support/canvas.js";
import { event } from "../support/events.js";
import { fakeTheme, NOW } from "../support/mount.js";
import { stubWorld } from "../support/world.js";

const quake = event({
  id: "us1",
  place: "Revised quake",
  mag: 5.1,
  magType: "mww",
  depthKm: 12.4,
  status: "reviewed",
  latitude: 0,
  longitude: 0,
  time: "2026-10-12T04:38:12.000Z",
  types: ["origin"],
});
const steady = event({ id: "us2", place: "Steady quake", types: ["origin"] });
const fixed = { ...quake, id: "us3", place: "Fixed quake" };

const revision = (over: Partial<ApiRevision>): ApiRevision => ({
  lineage: "us1",
  source: "feed",
  mergedFrom: null,
  supersededUpdated: "2026-10-12T05:00:00.000Z",
  byUpdated: "2026-10-12T06:00:00.000Z",
  seenAt: "2026-10-12T06:01:00.000Z",
  time: quake.time,
  latitude: 0,
  longitude: 0,
  depthKm: 12.4,
  mag: 5.1,
  magType: "mww",
  status: "reviewed",
  depthType: null,
  ...over,
});

const detailOf = (e: ApiEvent, revisions: ApiRevision[]): ApiEventDetail => ({
  ...e,
  firstSeen: "2026-10-12T05:00:00.000Z",
  lastSeen: "2026-10-12T05:00:00.000Z",
  detailCheckedUpdated: null,
  usgs: {},
  revisions,
});

const REVISIONS = [
  revision({
    mag: 4.9,
    magType: "mb",
    depthKm: 10,
    status: "automatic",
    supersededUpdated: "2026-10-12T04:45:00.000Z",
    byUpdated: "2026-10-12T05:10:00.000Z",
  }),
  revision({
    source: "reread",
    depthKm: 10,
    status: "automatic",
    supersededUpdated: "2026-10-12T05:10:00.000Z",
    byUpdated: "2026-10-13T09:30:00.000Z",
  }),
];

// A merged-away event whose depth the operator assigned, then a computed depth.
const FIXED_REVISIONS = [
  revision({
    lineage: "ci3",
    mergedFrom: "ci3",
    depthKm: 33,
    depthType: "operator assigned",
    byUpdated: "2026-10-12T05:10:00.000Z",
  }),
  revision({ lineage: "us3", depthKm: 35, depthType: "from location" }),
];

async function mountApp(api: ApiClient): Promise<VueWrapper> {
  stubWorld();
  stubCanvas();
  const router = createAppRouter(createMemoryHistory());
  await router.push("/earthquakes");
  const Root = defineComponent({
    setup() {
      provide(API, api);
      provide(MARKS, createMarks(null));
      provide(
        CLOCK,
        createClock(1e9, () => NOW),
      );
      provide(THEME, fakeTheme());
      provide(SETTINGS, createSettings(null));
      provide(MY_REGIONS, createMyRegions(null));
      return () => h(RouterView);
    },
  });
  const wrapper = mount(Root, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
  return wrapper;
}

const api = (): ApiClient =>
  fakeApi({
    events: vi.fn().mockResolvedValue(listOf([quake, steady, fixed])),
    event: vi
      .fn()
      .mockImplementation((id: string) =>
        Promise.resolve(
          id === "us1"
            ? detailOf(quake, REVISIONS)
            : id === "us3"
              ? detailOf(fixed, FIXED_REVISIONS)
              : detailOf(steady, []),
        ),
      ),
  });

async function openRow(w: VueWrapper, place: string): Promise<void> {
  const row = w.findAll("tbody tr").find((r) => r.text().includes(place));
  if (!row) throw new Error(`no row for ${place}`);
  await row.trigger("click");
  await flushPromises();
}

describe("revision history", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetFaultCache();
    resetCoverageCache();
    document.body.innerHTML = "";
  });

  it("R4: a collapsed count that opens to each change, oldest first, with ComCat's times", async () => {
    const w = await mountApp(api());
    await openRow(w, "Revised quake");
    const toggle = w.find(".detail .revisions button");
    expect(toggle.text()).toBe("Revisions (2)");
    expect(toggle.attributes("aria-expanded")).toBe("false");
    expect(w.findAll(".detail .revisions li")).toHaveLength(0);
    await toggle.trigger("click");
    expect(toggle.attributes("aria-expanded")).toBe("true");
    const lines = w.findAll(".detail .revisions li").map((l) => l.text().replace(/\s+/g, " "));
    expect(lines).toEqual([
      "2026-10-12 05:10 UTC · mb 4.9 → mww 5.1",
      "2026-10-13 09:30 UTC · depth 10.0 (probably fixed) → 12.4 km · automatic → reviewed · catalog re-read",
    ]);
  });

  it("T3 T4 T6: marks a kept depth fixed or probably fixed, and a computed one not at all", async () => {
    const w = await mountApp(api());
    await openRow(w, "Fixed quake");
    await w.find(".detail .revisions button").trigger("click");
    const lines = w.findAll(".detail .revisions li").map((l) => l.text().replace(/\s+/g, " "));
    expect(lines).toEqual([
      "2026-10-12 05:10 UTC · merged from ci3 · mww 5.1 · depth 33.0 (fixed) km · reviewed",
      "2026-10-12 06:00 UTC · depth 35.0 → 12.4 km",
    ]);
  });

  it("T3 (review): the event's side uses the depth type the panel looked up", async () => {
    const looked = { ...quake, id: "us4", place: "Looked-up quake", depthKm: 10, depthType: null };
    const w = await mountApp(
      fakeApi({
        events: vi.fn().mockResolvedValue(listOf([looked])),
        event: vi
          .fn()
          .mockResolvedValue(
            detailOf(looked, [
              revision({ lineage: "us4", depthKm: 35, depthType: "from location" }),
            ]),
          ),
        depthType: vi.fn().mockResolvedValue({ depthType: "from location" }),
      }),
    );
    await openRow(w, "Looked-up quake");
    await w.find(".detail .revisions button").trigger("click");
    const lines = w.findAll(".detail .revisions li").map((l) => l.text().replace(/\s+/g, " "));
    expect(lines).toEqual(["2026-10-12 06:00 UTC · depth 35.0 → 10.0 km"]);
  });

  it("R5: no revisions row for an event not revised since deploy", async () => {
    const w = await mountApp(api());
    await openRow(w, "Steady quake");
    expect(w.find(".detail .revisions").exists()).toBe(false);
  });
});
