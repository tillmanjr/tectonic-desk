// Acceptance tests for custom regions, slice A (docs/superpowers/specs/2026-12-12-custom-regions-design.md).
// Each test names the scenario numbers it covers.
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, provide } from "vue";
import { createMemoryHistory, RouterView, type Router } from "vue-router";
import RegionTabs from "../../src/components/RegionTabs.vue";
import type { ApiClient } from "../../src/lib/api.js";
import { createClock } from "../../src/lib/clock.js";
import { API, CLOCK, MARKS, MY_REGIONS, SETTINGS, THEME } from "../../src/lib/keys.js";
import { createMarks } from "../../src/lib/marks.js";
import { createMyRegions, type MyRegionsStore } from "../../src/lib/my-regions.js";
import { createSettings } from "../../src/lib/settings.js";
import { createAppRouter } from "../../src/router.js";
import { fakeApi } from "../support/api.js";
import { stubCanvas } from "../support/canvas.js";
import { fakeTheme, NOW } from "../support/mount.js";
import { memoryStorage, myRegion } from "../support/my-regions.js";
import { stubWorld } from "../support/world.js";

interface Mounted {
  wrapper: VueWrapper;
  router: Router;
  api: ApiClient;
  store: MyRegionsStore;
}

async function mountApp(path: string, store: MyRegionsStore): Promise<Mounted> {
  stubWorld();
  stubCanvas();
  const api = fakeApi();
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
      provide(MY_REGIONS, store);
      return () => h(RouterView);
    },
  });
  const wrapper = mount(Root, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
  return { wrapper, router, api, store };
}

const tabNames = (w: VueWrapper): string[] =>
  w.findAll(".tabs [role=tab]").map((t) => t.find(".tname").text());
const activeTab = (w: VueWrapper): string => w.find(".tabs [aria-selected=true] .tname").text();

async function fillForm(w: VueWrapper, v: Record<string, string>): Promise<void> {
  for (const [k, value] of Object.entries(v)) await w.find(`#rf-${k}`).setValue(value);
}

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
