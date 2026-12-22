// Acceptance tests for the layout reserve (docs/superpowers/specs/2026-12-16-layout-reserve-design.md).
// Each test names the scenario numbers it covers.
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import type { ApiEventList, ApiRegion, ApiVolcanoStatusList } from "@tectonic/shared";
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

/** A promise the test settles by hand, for an answer still in flight. */
function deferred<T>(): { promise: Promise<T>; resolve: (v: T) => void } {
  let resolve: (v: T) => void = () => undefined;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

async function mountApp(api: ApiClient, path: string): Promise<VueWrapper> {
  stubWorld();
  stubCanvas();
  const router = createAppRouter(createMemoryHistory());
  await router.push(path);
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

const shellBlocks = (w: VueWrapper): string[] =>
  w.findAll(".wrap [data-shell]").map((b) => b.attributes("data-shell") ?? "");

describe("layout reserve", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetFaultCache();
    resetCoverageCache();
    document.body.innerHTML = "";
  });

  it("P1: the page's skeleton holds its place until the regions arrive, then gives way", async () => {
    const regions = deferred<ApiRegion[]>();
    const base = fakeApi();
    const w = await mountApp(
      fakeApi({ regions: vi.fn().mockReturnValue(regions.promise) }),
      "/active",
    );
    expect(shellBlocks(w)).toEqual([
      "sumbar",
      "stats-earthquakes",
      "stats-volcanoes",
      "cards-earthquakes",
      "cards-volcanoes",
      "refine-earthquakes",
      "refine-volcanoes",
      "map",
      "analysis-earthquakes",
      "analysis-volcanoes",
    ]);
    // The footer comes after the skeleton, not straight after the top bar.
    const blocks = w.findAll(".wrap [data-shell]");
    const last = blocks[blocks.length - 1]?.element;
    const foot = w.find(".wrap > footer.foot").element;
    expect(last?.compareDocumentPosition(foot)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    regions.resolve(await base.regions());
    await flushPromises();
    expect(shellBlocks(w)).toEqual([]);
    expect(w.find(".mapcard svg.map").exists()).toBe(true);
  });

  it("P3: the quake cards hold placeholder rows until the list arrives; an empty list then says so", async () => {
    const list = deferred<ApiEventList>();
    const w = await mountApp(
      fakeApi({ events: vi.fn().mockReturnValue(list.promise) }),
      "/earthquakes",
    );
    const major = () => w.find("section.major");
    expect(major().findAll(".phrow")).toHaveLength(3);
    expect(major().text()).not.toContain("No events meet the threshold");

    list.resolve(listOf([]));
    await flushPromises();
    expect(major().findAll(".phrow")).toHaveLength(0);
    expect(major().text()).toContain("No events meet the threshold");
  });

  it("P3: a loaded list shows its cards, with no placeholder", async () => {
    const w = await mountApp(
      fakeApi({ events: vi.fn().mockResolvedValue(listOf([event({ id: "big", mag: 6.4 })])) }),
      "/earthquakes",
    );
    expect(w.findAll("section.major .phrow")).toHaveLength(0);
    expect(w.findAll("section.major .mcard").length).toBeGreaterThan(0);
  });

  it("P4: the volcano cards hold placeholder rows until the live status arrives", async () => {
    const status = deferred<ApiVolcanoStatusList>();
    const base = fakeApi();
    const w = await mountApp(
      fakeApi({ volcanoStatus: vi.fn().mockReturnValue(status.promise) }),
      "/volcanoes",
    );
    const cards = () => w.find("section.major");
    expect(cards().findAll(".phrow")).toHaveLength(3);
    expect(cards().find(".note").exists()).toBe(false);

    status.resolve(await base.volcanoStatus());
    await flushPromises();
    expect(cards().findAll(".phrow")).toHaveLength(0);
  });

  it("P4: a failed status load gives up the placeholders for the row's note", async () => {
    const w = await mountApp(
      fakeApi({ volcanoStatus: vi.fn().mockRejectedValue(new Error("offline")) }),
      "/volcanoes",
    );
    expect(w.findAll("section.major .phrow")).toHaveLength(0);
    expect(w.find("section.major .note").exists()).toBe(true);
  });

  it("P1: no skeleton under the error when the regions fail to load", async () => {
    const w = await mountApp(
      fakeApi({ regions: vi.fn().mockRejectedValue(new Error("offline")) }),
      "/earthquakes",
    );
    expect(w.find(".banner.error").exists()).toBe(true);
    expect(shellBlocks(w)).toEqual([]);
  });
});
