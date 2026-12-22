// Acceptance tests for hiding the summary (docs/superpowers/specs/2026-12-22-summary-fold-design.md).
// Each test names the scenario numbers it covers; F6c and F7 are in test/lib/summary-fold.test.ts.
import type { ApiEvent } from "@tectonic/shared";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, provide } from "vue";
import { createMemoryHistory, RouterView, type Router } from "vue-router";
import type { ApiClient } from "../../src/lib/api.js";
import { createClock } from "../../src/lib/clock.js";
import { resetCoverageCache } from "../../src/lib/coverage.js";
import { resetFaultCache } from "../../src/lib/faults.js";
import { API, CLOCK, MARKS, MY_REGIONS, SETTINGS, THEME } from "../../src/lib/keys.js";
import { createMarks } from "../../src/lib/marks.js";
import { createMyRegions } from "../../src/lib/my-regions.js";
import { createSettings, SETTINGS_KEY, type SettingsStore } from "../../src/lib/settings.js";
import { createAppRouter } from "../../src/router.js";
import { fakeApi, listOf } from "../support/api.js";
import { event } from "../support/events.js";
import { stubCanvas } from "../support/canvas.js";
import { fakeTheme, NOW } from "../support/mount.js";
import { memoryStorage } from "../support/my-regions.js";
import { stubWorld } from "../support/world.js";

/** Major events: three after 2026-10-10 (the hide in F6), one before it. */
const MAJORS: ApiEvent[] = [
  event({
    id: "a1",
    alert: "yellow",
    mag: 6.4,
    place: "12 km W of Ovalle, Chile",
    time: "2026-10-13T11:00:00.000Z",
  }),
  event({ id: "a2", mag: 6.1, place: "Kermadec Islands", time: "2026-10-12T06:00:00.000Z" }),
  event({ id: "a3", mag: 6.0, place: "Fiji region", time: "2026-10-11T06:00:00.000Z" }),
  event({ id: "b1", mag: 7.1, place: "East of Hokkaido, Japan", time: "2026-10-08T06:00:00.000Z" }),
];

function settingsHidden(at: string | null, storage: Storage | null = null): SettingsStore {
  const s = createSettings(storage);
  s.set({ ...s.current.value, summaryHiddenAt: at });
  return s;
}

async function mountApp(
  settings: SettingsStore,
  path = "/",
  over: Partial<ApiClient> = {},
): Promise<{ w: VueWrapper; router: Router }> {
  stubWorld();
  stubCanvas();
  const router = createAppRouter(createMemoryHistory());
  await router.push(path);
  const Root = defineComponent({
    setup() {
      provide(API, fakeApi({ events: vi.fn().mockResolvedValue(listOf(MAJORS)), ...over }));
      provide(MARKS, createMarks(null));
      provide(
        CLOCK,
        createClock(1e9, () => NOW),
      );
      provide(THEME, fakeTheme());
      provide(SETTINGS, settings);
      provide(MY_REGIONS, createMyRegions(null));
      return () => h(RouterView);
    },
  });
  const w = mount(Root, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
  return { w, router };
}

const toggle = (w: VueWrapper) => w.find(".sumbar .sumbtn");
const tiles = (w: VueWrapper) => w.findAll("section.stats");
const bands = (w: VueWrapper) => w.findAll("section.major");

describe("hiding the summary", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetFaultCache();
    resetCoverageCache();
    document.body.innerHTML = "";
  });

  it("F1 F2 F3 F8: one switch hides the tiles and card bands into a line of figures, and brings them back", async () => {
    const storage = memoryStorage();
    const settings = createSettings(storage);
    const { w } = await mountApp(settings);
    expect(toggle(w).text()).toBe("Hide summary");
    expect(toggle(w).attributes("aria-expanded")).toBe("true");
    expect(tiles(w)).toHaveLength(2);
    expect(bands(w)).toHaveLength(2);
    expect(w.find(".sumline").exists()).toBe(false);

    await toggle(w).trigger("click");
    expect(tiles(w)).toHaveLength(0);
    expect(bands(w)).toHaveLength(0);
    expect(toggle(w).text()).toBe("Show summary");
    expect(toggle(w).attributes("aria-expanded")).toBe("false");
    const parts = w.findAll(".sumline .sumpart").map((p) => p.text());
    expect(parts[0]).toMatch(/^4 events · largest M7\.1 East of Hokkaido, Japan · 4 major$/);
    expect(parts[1]).toMatch(/^USGS elevated 1 \(Watch\) · GeoNet 1/);
    expect(JSON.parse(storage.getItem(SETTINGS_KEY) ?? "{}")).toMatchObject({
      summaryHiddenAt: NOW.toISOString(),
    });
    // the refine bars and the map stay
    expect(w.findAll(".filters.refine").length).toBeGreaterThan(0);

    await toggle(w).trigger("click");
    expect(tiles(w)).toHaveLength(2);
    expect(bands(w)).toHaveLength(2);
    expect(settings.current.value.summaryHiddenAt).toBeNull();
  });

  it("F4 F8: hidden stays hidden on every page; Space keeps its Sun strip and shows its own figures", async () => {
    const { w, router } = await mountApp(
      settingsHidden("2026-10-13T11:59:00.000Z"),
      "/earthquakes",
    );
    expect(tiles(w)).toHaveLength(0);
    expect(w.findAll(".sumline .sumpart")).toHaveLength(1);
    await router.push("/volcanoes");
    await flushPromises();
    expect(tiles(w)).toHaveLength(0);
    expect(w.find(".bulletins").exists()).toBe(false);
    expect(w.find(".sumline .sumpart").text()).toMatch(/^USGS elevated/);
    await router.push("/space");
    await flushPromises();
    expect(tiles(w)).toHaveLength(0);
    expect(w.find("[data-tour='space.alerts']").exists()).toBe(false);
    expect(w.find("[data-tour='space.sun']").exists()).toBe(true);
    expect(w.find(".sumline .sumpart").text()).toMatch(/^Kp /);
  });

  it("F5: a reload keeps it hidden", async () => {
    const storage = memoryStorage();
    storage.setItem(SETTINGS_KEY, JSON.stringify({ summaryHiddenAt: "2026-10-13T11:59:00.000Z" }));
    const { w } = await mountApp(createSettings(storage));
    expect(tiles(w)).toHaveLength(0);
    expect(toggle(w).text()).toBe("Show summary");
    storage.setItem(SETTINGS_KEY, JSON.stringify({ summaryHiddenAt: "not a time" }));
    expect(createSettings(storage).current.value.summaryHiddenAt).toBeNull();
  });

  it("F6: arrivals while hidden stand out, newest first, three chips then +N, and a chip opens its item", async () => {
    const { w, router } = await mountApp(settingsHidden("2026-10-10T00:00:00.000Z"));
    // a1, a2, a3 and Kilauea (level since 2026-10-12 20:00) came after the hide; b1 and White Island before
    expect(toggle(w).text()).toBe("Show summary · 4 new");
    expect(toggle(w).classes()).toContain("fresh");
    const chips = w.findAll(".sumline .newchip");
    expect(chips.map((c) => c.text())).toEqual([
      "NEWM6.4 · 12 km W of Ovalle, Chile · 1.0 h ago",
      "NEWKilauea · USGS Watch · Orange · 16 h ago",
      "NEWM6.1 · Kermadec Islands · 30 h ago",
    ]);
    expect(w.find(".sumline .newmore").text()).toBe("+1");
    expect(chips[0]?.attributes("style")).toContain("var(--sev-yellow)");
    await chips[0]?.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query.event).toBe("a1");
    await chips[1]?.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query.volcano).toBe("332010");
  });

  it("F6b: shown again, the arrivals' cards keep an accent outline until the next hide", async () => {
    // Earthquakes alone shows three rows: b1 (before the hide), a1 and a2 (after)
    const { w, router } = await mountApp(
      settingsHidden("2026-10-10T00:00:00.000Z"),
      "/earthquakes",
    );
    await toggle(w).trigger("click");
    expect(toggle(w).classes()).not.toContain("fresh");
    const fresh = () => w.findAll(".mcard.isnew").map((c) => c.find(".t").text());
    expect(fresh()).toEqual(["M6.4 · 12 km W of Ovalle, Chile", "M6.1 · Kermadec Islands"]);
    await router.push("/volcanoes");
    await flushPromises();
    expect(fresh()).toEqual(["Kilauea · United States"]);
    await toggle(w).trigger("click");
    await toggle(w).trigger("click");
    expect(w.findAll(".mcard.isnew")).toHaveLength(0);
  });

  it("F6 F6b: on Space a new SWPC alert stands out, and its chip brings the alerts back with it outlined", async () => {
    // K05W was issued at 11:02, after the hide; K04A at 08:31, before it
    const { w } = await mountApp(settingsHidden("2026-10-13T10:00:00.000Z"), "/space");
    expect(toggle(w).text()).toBe("Show summary · 1 new");
    const chips = w.findAll(".sumline .newchip");
    expect(chips).toHaveLength(1);
    expect(chips[0]?.text()).toMatch(/^NEW.+ · 58 min ago$/);
    await chips[0]?.trigger("click");
    expect(w.find("[data-tour='space.alerts']").exists()).toBe(true);
    expect(w.findAll(".mcard.alert.isnew")).toHaveLength(1);
  });
});
