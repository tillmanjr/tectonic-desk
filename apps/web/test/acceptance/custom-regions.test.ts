// Acceptance tests for custom regions (docs/superpowers/specs/2026-12-12-custom-regions-design.md).
// Each test names the scenario numbers it covers.
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, provide } from "vue";
import { createMemoryHistory, RouterView, type Router } from "vue-router";
import MapDraftBox from "../../src/components/MapDraftBox.vue";
import RegionTabs from "../../src/components/RegionTabs.vue";
import type { ApiClient, GeoName } from "../../src/lib/api.js";
import { createClock } from "../../src/lib/clock.js";
import { API, CLOCK, MARKS, MY_REGIONS, SETTINGS, THEME } from "../../src/lib/keys.js";
import { createMarks } from "../../src/lib/marks.js";
import { createMyRegions, type MyRegionsStore } from "../../src/lib/my-regions.js";
import { createSettings, type SettingsStore } from "../../src/lib/settings.js";
import { createAppRouter } from "../../src/router.js";
import { resetCoverageCache } from "../../src/lib/coverage.js";
import { resetFaultCache } from "../../src/lib/faults.js";
import { fakeApi, listOf } from "../support/api.js";
import { event } from "../support/events.js";
import { faultsTopology } from "../support/faults.js";
import { stubCanvas } from "../support/canvas.js";
import { fakeTheme, NOW } from "../support/mount.js";
import { memoryStorage, myRegion } from "../support/my-regions.js";
import { stubWorld } from "../support/world.js";

interface Mounted {
  wrapper: VueWrapper;
  router: Router;
  api: ApiClient;
  store: MyRegionsStore;
  settings: SettingsStore;
}

/** Settings with Labs → Custom regions on, as every scenario but the Labs ones assumes. */
function labsOn(): SettingsStore {
  const s = createSettings(null);
  s.set({ ...s.current.value, labs: { customRegions: true } });
  return s;
}

async function mountApp(
  path: string,
  store: MyRegionsStore,
  api: ApiClient = fakeApi(),
  settings: SettingsStore = labsOn(),
): Promise<Mounted> {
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
      provide(SETTINGS, settings);
      provide(MY_REGIONS, store);
      return () => h(RouterView);
    },
  });
  const wrapper = mount(Root, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
  return { wrapper, router, api, store, settings };
}

const tabNames = (w: VueWrapper): string[] =>
  w.findAll(".tabs [role=tab]").map((t) => t.find(".tname").text());
const activeTab = (w: VueWrapper): string => w.find(".tabs [aria-selected=true] .tname").text();

async function fillForm(w: VueWrapper, v: Record<string, string>): Promise<void> {
  for (const [k, value] of Object.entries(v)) await w.find(`#rf-${k}`).setValue(value);
}

/** The Bay Area box around the fixture's Hayward and Pleasanton traces. */
const BAY = { minLon: -123, minLat: 37, maxLon: -121, maxLat: 38.5 };
/** One quake on the Hayward trace, one 60 km off it, both inside BAY. */
const bayApi = (): ApiClient =>
  fakeApi({
    events: vi
      .fn()
      .mockResolvedValue(
        listOf([
          event({ id: "on", latitude: 37.55, longitude: -122.05 }),
          event({ id: "off", latitude: 37.1, longitude: -122.9 }),
        ]),
      ),
  });

describe("custom regions behind Settings → Labs", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("L1 is off by default: no ＋, no reader's tabs, no More; Labs expands to the toggle", async () => {
    const store = createMyRegions(null);
    store.save(myRegion({ name: "Arc" }));
    const { wrapper } = await mountApp("/earthquakes", store, fakeApi(), createSettings(null));
    expect(wrapper.find(".newregion").exists()).toBe(false);
    expect(wrapper.find(".tabs .mine").exists()).toBe(false);
    expect(wrapper.find(".tabs .more").exists()).toBe(false);
    await wrapper.find(".settings-btn").trigger("click");
    const labs = wrapper.find(".settings-menu .labs");
    expect(labs.find(".labs-head").attributes("aria-expanded")).toBe("false");
    expect(labs.find(".lab-custom-regions").exists()).toBe(false);
    await labs.find(".labs-head").trigger("click");
    expect(wrapper.find(".labs-head").attributes("aria-expanded")).toBe("true");
    expect(wrapper.find(".lab-custom-regions").text()).toBe("Off");
    expect(wrapper.find(".labs .hint").text()).toContain("may change or go away");
  });

  it("L2 turning it on shows ＋ and the reader's tabs at once, and is kept", async () => {
    const store = createMyRegions(null);
    store.save(myRegion({ name: "Arc" }));
    const settings = createSettings(null);
    const { wrapper } = await mountApp("/earthquakes", store, fakeApi(), settings);
    await wrapper.find(".settings-btn").trigger("click");
    await wrapper.find(".labs-head").trigger("click");
    await wrapper.find(".lab-custom-regions").trigger("click");
    expect(settings.current.value.labs.customRegions).toBe(true);
    expect(wrapper.find(".lab-custom-regions").text()).toBe("On");
    expect(wrapper.find(".newregion").exists()).toBe(true);
    expect(tabNames(wrapper)).toContain("Arc");
  });

  it("L3 off: a link to a saved region opens Global with a note; turned off on one, it leaves too", async () => {
    const store = createMyRegions(null);
    const r = store.save(myRegion({ name: "Arc" }));
    const off = await mountApp(`/earthquakes/${r.id}`, store, fakeApi(), createSettings(null));
    expect(off.router.currentRoute.value.path).toBe("/earthquakes");
    expect(off.wrapper.find(".notice").text()).toBe("Custom regions are off (Settings → Labs).");
    expect(store.list.value).toHaveLength(1);
    off.wrapper.unmount();
    const on = await mountApp(`/earthquakes/${r.id}`, store);
    expect(on.router.currentRoute.value.path).toBe(`/earthquakes/${r.id}`);
    await on.wrapper.find(".tabs .edit").trigger("click");
    expect(on.wrapper.find(".regionform").exists()).toBe(true);
    on.settings.set({ ...on.settings.current.value, labs: { customRegions: false } });
    await flushPromises();
    expect(on.router.currentRoute.value.path).toBe("/earthquakes");
    expect(on.wrapper.find(".regionform").exists()).toBe(false);
  });
});

describe("custom regions (slice C: faults and volcanoes)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
    resetFaultCache();
  });

  it("#10 offers the faults in the box, searchable, with All earthquakes as the default", async () => {
    const store = createMyRegions(null);
    const r = store.save(myRegion({ name: "Bay", bbox: BAY }));
    const { wrapper } = await mountApp(`/earthquakes/${r.id}`, store);
    await wrapper.find(".tabs .edit").trigger("click");
    await flushPromises();
    expect(wrapper.find("[data-fmode=all]").attributes("aria-pressed")).toBe("true");
    await wrapper.find("[data-fmode=near]").trigger("click");
    await flushPromises();
    const names = () => wrapper.findAll(".faultlist label").map((l) => l.find(".fname").text());
    expect(names()).toEqual(["Hayward fault zone · Southern Hayward section", "Pleasanton fault"]);
    await wrapper.find("#rf-fq").setValue("hay");
    expect(names()).toEqual(["Hayward fault zone · Southern Hayward section"]);
    expect(wrapper.find<HTMLInputElement>("#rf-km").element.value).toBe("10");
    expect(wrapper.find(".faultpick .hint").text()).toContain("ignores dip");
  });

  it("#11 has no fault picker for a box away from the West Coast fault data", async () => {
    const store = createMyRegions(null);
    const r = store.save(myRegion({ name: "Arc" }));
    const { wrapper } = await mountApp(`/earthquakes/${r.id}`, store);
    await wrapper.find(".tabs .edit").trigger("click");
    await flushPromises();
    expect(wrapper.find("[data-fmode]").exists()).toBe(false);
    expect(wrapper.find(".faultnote").text()).toContain("West Coast US fault data only");
  });

  it("#12 #24 keeps only quakes near the chosen faults, everywhere the events are shown", async () => {
    const store = createMyRegions(null);
    const r = store.save(
      myRegion({ name: "Bay", bbox: BAY, faults: { mode: "near", ids: ["55-c"], km: 10 } }),
    );
    const { wrapper } = await mountApp(`/earthquakes/${r.id}`, store, bayApi());
    await flushPromises();
    expect(wrapper.findAll("tr.ev")).toHaveLength(1);
    expect(wrapper.find(".stats .scope").text()).toBe("near 1 fault · 10 km");
    expect(wrapper.find(".mapcount").text()).toBe("Showing 1 of 1 events");
  });

  it("#12 counts faults in the label, and keeps every quake when the traces will not load", async () => {
    const store = createMyRegions(null);
    const two = store.save(
      myRegion({ name: "Bay", bbox: BAY, faults: { mode: "near", ids: ["55-c", "238"], km: 5 } }),
    );
    const ok = await mountApp(`/earthquakes/${two.id}`, store, bayApi());
    expect(ok.wrapper.find(".stats .scope").text()).toBe("near 2 faults · 5 km");
    ok.wrapper.unmount();
    resetFaultCache();
    const api = bayApi();
    vi.mocked(api.geo).mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const down = await mountApp(`/earthquakes/${two.id}`, store, api);
    expect(down.wrapper.find(".stats .scope").exists()).toBe(false);
    expect(down.wrapper.findAll("tr.ev")).toHaveLength(2);
  });

  it("#24 counts fault sections, not the pieces the file splits them into", async () => {
    const store = createMyRegions(null);
    // 55-c and its sibling piece 55-d are one section; the fixture has no 55-d, so add it.
    const collection = faultsTopology.objects.faults;
    if (collection?.type !== "GeometryCollection") throw new Error("fixture shape");
    const [hayward] = collection.geometries;
    if (hayward === undefined) throw new Error("fixture shape");
    const split = {
      ...faultsTopology,
      objects: {
        faults: {
          ...collection,
          geometries: [
            ...collection.geometries,
            { ...hayward, properties: { ...hayward.properties, id: "55-d" } },
          ],
        },
      },
    };
    const api = bayApi();
    const geo = api.geo;
    vi.mocked(api.geo).mockImplementation((name: GeoName) =>
      name === "wc-qfaults" ? Promise.resolve(split) : geo(name),
    );
    const r = store.save(
      myRegion({ name: "Bay", bbox: BAY, faults: { mode: "near", ids: ["55-c", "55-d"], km: 10 } }),
    );
    const { wrapper } = await mountApp(`/earthquakes/${r.id}`, store, api);
    expect(wrapper.find(".stats .scope").text()).toBe("near 1 fault · 10 km");
  });

  it("#23 opens the map, table and charts on the region's own window, still narrowable", async () => {
    const store = createMyRegions(null);
    const r = store.save(myRegion({ name: "Year", days: 365, minMag: 3 }));
    const { wrapper, router, api } = await mountApp(`/earthquakes/${r.id}`, store);
    expect(wrapper.find(".filters").text()).toContain("M3+ · 1 year");
    expect(vi.mocked(api.events).mock.calls.at(-1)?.[0]).toMatchObject({
      since: "2025-10-13T00:00:00.000Z",
      minMag: 3,
    });
    // An explicit range in the route still wins.
    await router.replace({ query: { since: "2026-10-01" } });
    await flushPromises();
    expect(vi.mocked(api.events).mock.calls.at(-1)?.[0]).toMatchObject({
      since: "2026-10-01T00:00:00.000Z",
    });
  });

  it("#25 says how far back the catalogue is complete when the window reaches past it", async () => {
    resetCoverageCache();
    const store = createMyRegions(null);
    const long = store.save(myRegion({ name: "Long", days: 36500 }));
    const short = store.save(myRegion({ name: "Short", days: 30 }));
    const low = store.save(myRegion({ name: "Low", days: 30, minMag: 1 }));
    const a = await mountApp(`/earthquakes/${long.id}`, store);
    await flushPromises();
    expect(a.wrapper.find(".status .coverage").text()).toBe(
      "Complete at M2.5+ from 2016-10-01 in this box; earlier events may be missing.",
    );
    await a.router.push(`/earthquakes/${short.id}`);
    await flushPromises();
    expect(a.wrapper.find(".status .coverage").exists()).toBe(false);
    await a.router.push(`/earthquakes/${low.id}`);
    await flushPromises();
    expect(a.wrapper.find(".status .coverage").text()).toContain("Not backfilled at M1+");
    await a.router.push("/earthquakes/wc");
    await flushPromises();
    expect(a.wrapper.find(".status .coverage").exists()).toBe(false);
  });

  it("drops a fault load that a region switch has overtaken", async () => {
    const store = createMyRegions(null);
    const r = store.save(
      myRegion({ name: "Bay", bbox: BAY, faults: { mode: "near", ids: ["55-c"], km: 10 } }),
    );
    const api = bayApi();
    // One pending answer for every request for the traces (the map asks too).
    let release: (v: unknown) => void = () => undefined;
    const pending = new Promise((res) => {
      release = res;
    });
    const geo = api.geo;
    vi.mocked(api.geo).mockImplementation((name: GeoName) =>
      name === "wc-qfaults" ? pending : geo(name),
    );
    const { wrapper, router } = await mountApp(`/earthquakes/${r.id}`, store, api);
    await router.push("/earthquakes/wc");
    await flushPromises();
    release(faultsTopology);
    await flushPromises();
    expect(wrapper.find(".stats .scope").exists()).toBe(false);
  });

  it("#12 saves a fault choice from the form", async () => {
    const store = createMyRegions(null);
    const r = store.save(myRegion({ name: "Bay", bbox: BAY }));
    const { wrapper } = await mountApp(`/earthquakes/${r.id}`, store, bayApi());
    expect(wrapper.findAll("tr.ev")).toHaveLength(2);
    await wrapper.find(".tabs .edit").trigger("click");
    await flushPromises();
    await wrapper.find("[data-fmode=near]").trigger("click");
    await flushPromises();
    await wrapper.find(".rf-save").trigger("click");
    expect(wrapper.find(".regionform .err").text()).toContain("Choose at least one fault");
    await wrapper.find("input[data-fault='55-c']").setValue(true);
    await wrapper.find("#rf-km").setValue("20");
    await wrapper.find(".rf-save").trigger("click");
    await flushPromises();
    expect(store.find(r.id)?.faults).toEqual({ mode: "near", ids: ["55-c"], km: 20 });
    expect(wrapper.findAll("tr.ev")).toHaveLength(1);
  });

  it("#13 #14 offers the volcanoes in the box, keeps picks outside it flagged, and shows only picks inside", async () => {
    const store = createMyRegions(null);
    const pnw = { minLon: -124, minLat: 36, maxLon: -120, maxLat: 48 };
    const r = store.save(myRegion({ name: "Cascades", bbox: pnw, content: "volcanoes" }));
    const { wrapper } = await mountApp(`/volcanoes/${r.id}`, store);
    await flushPromises();
    expect(wrapper.find(".mapcount").text()).toBe("Showing 2 of 2 volcanoes");
    await wrapper.find(".tabs .edit").trigger("click");
    await wrapper.find("[data-vmode=chosen]").trigger("click");
    await flushPromises();
    const rows = () => wrapper.findAll(".volclist label").map((l) => l.find(".vname").text());
    expect(rows()).toEqual(["Clear Lake", "St. Helens"]);
    await wrapper.find("#rf-vq").setValue("hel");
    expect(rows()).toEqual(["St. Helens"]);
    await wrapper.find("#rf-vq").setValue("");
    await wrapper.find("input[data-volcano='321050']").setValue(true);
    // Shrink the box below St. Helens: the pick stays, flagged.
    await fillForm(wrapper, { n: "40" });
    expect(wrapper.find(".volclist label.out").text()).toContain("outside the box · not shown");
    await wrapper.find("input[data-volcano='323010']").setValue(true);
    await wrapper.find(".rf-save").trigger("click");
    await flushPromises();
    expect(store.find(r.id)?.volcanoes).toEqual({ mode: "chosen", ids: [321050, 323010] });
    expect(wrapper.find(".mapcount").text()).toBe("Showing 1 of 1 volcanoes");
  });

  it("#20 finds volcanoes on both sides of 180° in a box that crosses it", async () => {
    const store = createMyRegions(null);
    const r = store.save(
      myRegion({
        name: "Kermadec",
        bbox: { minLon: 170, minLat: -40, maxLon: -170, maxLat: -14 },
        content: "volcanoes",
      }),
    );
    const { wrapper } = await mountApp(`/volcanoes/${r.id}`, store);
    await flushPromises();
    expect(wrapper.find(".mapcount").text()).toBe("Showing 1 of 1 volcanoes");
  });
});

describe("custom regions (slice B: map)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("#18 #27 #28 draws a custom region's box faintly, disables Field with a reason, and has no centre control", async () => {
    const store = createMyRegions(null);
    const r = store.save(myRegion({ name: "Arc" }));
    const { wrapper } = await mountApp(`/earthquakes/${r.id}`, store);
    expect(wrapper.find(".regionbox").exists()).toBe(true);
    const field = wrapper.find<HTMLSelectElement>("select[aria-label='Field overlay']");
    expect(field.element.disabled).toBe(true);
    expect(wrapper.find(".fieldpick").attributes("data-hint")).toContain("Global and West Coast");
    expect(wrapper.find(".centrepick").exists()).toBe(false);
  });

  it("#2 shows the draft box on the map while the form is open, both ways in sync with the fields", async () => {
    const { wrapper } = await mountApp("/earthquakes", createMyRegions(null));
    expect(wrapper.find(".draftbox").exists()).toBe(false);
    await wrapper.find(".newregion").trigger("click");
    const box = wrapper.find(".draftbox .dbox");
    expect(box.exists()).toBe(true);
    const before = box.attributes("d");
    await fillForm(wrapper, { w: "-130" });
    expect(wrapper.find(".draftbox .dbox").attributes("d")).not.toBe(before);
    // A box drawn on the map fills the fields.
    wrapper.findComponent(MapDraftBox).vm.$emit("draw", {
      minLon: 170,
      minLat: -40,
      maxLon: -170,
      maxLat: -14,
    });
    await flushPromises();
    const value = (k: string) => wrapper.find<HTMLInputElement>(`#rf-${k}`).element.value;
    expect([value("w"), value("s"), value("e"), value("n")]).toEqual(["170", "-40", "-170", "-14"]);
    expect(wrapper.find(".regionform .size").text()).toContain("crosses 180°");
    await wrapper.find(".rf-cancel").trigger("click");
    expect(wrapper.find(".draftbox").exists()).toBe(false);
  });
});

describe("custom regions (slice A)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("#1 #31 opens a new-region form with defaults and the device-only notice, and saves under a my- id", async () => {
    const storage = memoryStorage();
    const { wrapper, router, api } = await mountApp("/earthquakes", createMyRegions(storage));
    await wrapper.find(".newregion").trigger("click");
    const form = wrapper.find(".regionform");
    expect(form.exists()).toBe(true);
    expect(form.find(".devnote").text()).toContain("Saved in this browser only");
    expect(form.find<HTMLInputElement>("#rf-mag").element.value).toBe("2.5");
    expect(form.find<HTMLInputElement>("#rf-days").element.value).toBe("30");
    expect(form.find("[data-content=everything]").attributes("aria-pressed")).toBe("true");
    await fillForm(wrapper, { name: "Ñuble arc", w: "-74", s: "-40", e: "-69", n: "-34" });
    await wrapper.find(".rf-save").trigger("click");
    await flushPromises();
    expect(wrapper.find(".regionform").exists()).toBe(false);
    expect(router.currentRoute.value.path).toMatch(/^\/earthquakes\/my-[a-z0-9]+$/);
    expect(activeTab(wrapper)).toBe("Ñuble arc");
    expect(vi.mocked(api.events).mock.calls.at(-1)?.[0]).toMatchObject({
      bbox: "-74,-40,-69,-34",
      minMag: 2.5,
    });
    expect(wrapper.find(".status").text()).toContain("saved on this device only");
    // Survives a reload: a new store over the same storage.
    expect(createMyRegions(storage).list.value.map((r) => r.name)).toEqual(["Ñuble arc"]);
  });

  it("#4 blocks saving without a name, with South not below North, or a latitude out of range", async () => {
    const { wrapper, store } = await mountApp("/earthquakes", createMyRegions(null));
    await wrapper.find(".newregion").trigger("click");
    await fillForm(wrapper, { name: "  ", w: "-74", s: "-30", e: "-69", n: "-34" });
    await wrapper.find(".rf-save").trigger("click");
    expect(wrapper.find("#rf-name").classes()).toContain("bad");
    expect(wrapper.find("#rf-s").classes()).toContain("bad");
    await fillForm(wrapper, { name: "Arc", s: "-40", n: "95" });
    await wrapper.find(".rf-save").trigger("click");
    expect(wrapper.find("#rf-n").classes()).toContain("bad");
    expect(wrapper.find(".regionform .err").text()).toContain("North");
    expect(store.list.value).toHaveLength(0);
  });

  it("#3 accepts a box that crosses the antimeridian and queries it as one box", async () => {
    const { wrapper, api } = await mountApp("/earthquakes", createMyRegions(null));
    await wrapper.find(".newregion").trigger("click");
    await fillForm(wrapper, { name: "Tonga–Kermadec", w: "170", s: "-40", e: "-170", n: "-14" });
    expect(wrapper.find(".regionform .size").text()).toContain("20.0° × 26.0° · crosses 180°");
    await wrapper.find(".rf-save").trigger("click");
    await flushPromises();
    expect(vi.mocked(api.events).mock.calls.at(-1)?.[0]).toMatchObject({
      bbox: "170,-40,-170,-14",
    });
  });

  it("#5 edits and deletes a region, deleting only after confirmation", async () => {
    const store = createMyRegions(null);
    const r = store.save(myRegion({ name: "Cascadia" }));
    const { wrapper, router } = await mountApp(`/earthquakes/${r.id}`, store);
    await wrapper.find(".tabs .edit").trigger("click");
    await fillForm(wrapper, { name: "Cascadia margin" });
    await wrapper.find(".rf-save").trigger("click");
    await flushPromises();
    expect(activeTab(wrapper)).toBe("Cascadia margin");
    await wrapper.find(".tabs .edit").trigger("click");
    await wrapper.find(".rf-delete button").trigger("click");
    expect(store.list.value).toHaveLength(1);
    await wrapper.find(".rf-delete .yes").trigger("click");
    await flushPromises();
    expect(store.list.value).toHaveLength(0);
    expect(router.currentRoute.value.path).toBe("/earthquakes");
  });

  it("#6 #7 #8 shows each region's tab only on pages its content fits", async () => {
    const store = createMyRegions(null);
    store.save(myRegion({ name: "Both", content: "everything" }));
    store.save(myRegion({ name: "Quakes", content: "earthquakes" }));
    store.save(myRegion({ name: "Volcs", content: "volcanoes" }));
    store.pin(store.list.value[0]?.id ?? "");
    store.pin(store.list.value[1]?.id ?? "");
    const quakes = await mountApp("/earthquakes", store);
    expect(tabNames(quakes.wrapper)).toEqual(["Global", "West Coast US", "Both", "Quakes"]);
    quakes.wrapper.unmount();
    const volcs = await mountApp("/volcanoes", store);
    expect(tabNames(volcs.wrapper)).toEqual(["Global", "West Coast US", "Both", "Volcs"]);
    volcs.wrapper.unmount();
    const active = await mountApp("/active", store);
    await active.wrapper.find(".tabs .more").trigger("click");
    expect(active.wrapper.find(".regionmenu").text()).toContain("Volcs");
  });

  it("#9 a region its content hides on this page opens the page at Global with a notice", async () => {
    const store = createMyRegions(null);
    const r = store.save(myRegion({ name: "Quakes", content: "earthquakes" }));
    const { wrapper, router } = await mountApp(`/volcanoes/${r.id}`, store);
    expect(router.currentRoute.value.path).toBe("/volcanoes");
    expect(wrapper.find(".notice").text()).toContain("Quakes shows earthquakes only");
  });

  it("#30 a custom region this device lacks opens Global with an import hint", async () => {
    const { wrapper, router } = await mountApp("/earthquakes/my-elsewhere", createMyRegions(null));
    expect(router.currentRoute.value.path).toBe("/earthquakes");
    expect(wrapper.find(".notice").text()).toContain("saved on another device");
  });

  it("#15 #16 keeps two inline (pins first, then most recent) and shows a pick from More as a temporary tab", async () => {
    const store = createMyRegions(null);
    for (const name of ["A", "B", "C", "D"]) store.save(myRegion({ name }));
    const [a, b, c] = store.list.value;
    store.used(a?.id ?? "");
    store.used(b?.id ?? "");
    const { wrapper } = await mountApp("/earthquakes", store);
    expect(tabNames(wrapper)).toEqual(["Global", "West Coast US", "B", "A"]);
    await wrapper.find(".tabs .more").trigger("click");
    const menu = wrapper.find(".regionmenu");
    expect(menu.findAll(".mpick").map((m) => m.text())).toEqual(["C", "D"]);
    // Pin C from the menu: pins come first.
    await menu.find(`[data-pin="${c?.id ?? ""}"]`).trigger("click");
    expect(tabNames(wrapper)).toEqual(["Global", "West Coast US", "C", "B"]);
    // With one pin, a pick from More becomes the most recent and takes the second place.
    await wrapper.findAll(".regionmenu .mpick").at(-1)?.trigger("click");
    await flushPromises();
    expect(tabNames(wrapper)).toEqual(["Global", "West Coast US", "C", "D"]);
    // With both places pinned, a pick from More shows as a temporary third tab while active.
    store.pin(store.list.value[3]?.id ?? "");
    await wrapper.find(".tabs .more").trigger("click");
    expect(wrapper.findAll(".regionmenu .mpick").map((m) => m.text())).toEqual(["A", "B"]);
    await wrapper.findAll(".regionmenu .mpick")[0]?.trigger("click");
    await flushPromises();
    expect(tabNames(wrapper)).toEqual(["Global", "West Coast US", "C", "D", "A"]);
    expect(wrapper.find(".tabs .temp .tname").text()).toBe("A");
    await wrapper.findAll(".tabs [role=tab]")[0]?.trigger("click");
    await flushPromises();
    expect(tabNames(wrapper)).toEqual(["Global", "West Coast US", "C", "D"]);
  });

  it("#1 cancel closes the form without saving; a volcanoes-only region saved here opens on Volcanoes", async () => {
    const { wrapper, router, store } = await mountApp("/earthquakes", createMyRegions(null));
    await wrapper.find(".newregion").trigger("click");
    await wrapper.find(".rf-cancel").trigger("click");
    expect(wrapper.find(".regionform").exists()).toBe(false);
    expect(store.list.value).toHaveLength(0);
    await wrapper.find(".newregion").trigger("click");
    await fillForm(wrapper, { name: "Arc" });
    await wrapper.find("[data-content=volcanoes]").trigger("click");
    await wrapper.find(".rf-save").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toMatch(/^\/volcanoes\/my-/);
  });

  it("#7 an earthquakes-only region saved on the Volcanoes page opens on Earthquakes", async () => {
    const { wrapper, router } = await mountApp("/volcanoes", createMyRegions(null));
    await wrapper.find(".newregion").trigger("click");
    await fillForm(wrapper, { name: "Arc" });
    await wrapper.find("[data-content=earthquakes]").trigger("click");
    await wrapper.find(".rf-save").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toMatch(/^\/earthquakes\/my-/);
  });

  it("ignores an edit request for a region that has since gone", async () => {
    const { wrapper } = await mountApp("/earthquakes", createMyRegions(null));
    wrapper.findComponent(RegionTabs).vm.$emit("edit", "my-gone");
    await flushPromises();
    expect(wrapper.find(".regionform").exists()).toBe(false);
  });

  it("#5 deleting a region that is not open leaves the view alone", async () => {
    const store = createMyRegions(null);
    const r = store.save(myRegion({ name: "Arc" }));
    const { wrapper, router } = await mountApp(`/earthquakes/${r.id}`, store);
    await wrapper.find(".tabs .edit").trigger("click");
    await wrapper.findAll(".tabs [role=tab]")[1]?.trigger("click");
    await flushPromises();
    await wrapper.find(".rf-delete button").trigger("click");
    await wrapper.find(".rf-delete .yes").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/earthquakes/wc");
    expect(store.list.value).toHaveLength(0);
  });

  it("pins at most two regions", async () => {
    const store = createMyRegions(null);
    for (const name of ["A", "B", "C"]) store.save(myRegion({ name }));
    const ids = store.list.value.map((r) => r.id);
    expect(ids.map((id) => store.pin(id))).toEqual([true, true, false]);
    const { wrapper } = await mountApp("/earthquakes", store);
    await wrapper.find(".tabs .more").trigger("click");
    expect(wrapper.find(`[data-pin="${ids[2] ?? ""}"]`).attributes("disabled")).toBeDefined();
  });
});
