// Acceptance tests for the compact header (docs/superpowers/specs/2026-12-22-compact-header-design.md).
// Each test names the scenario numbers it covers. Layout (H6, H7) is the existing one-line check;
// happy-dom lays nothing out, so here only the icon form's class and order are checked.
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, provide } from "vue";
import { createMemoryHistory, RouterView, type Router } from "vue-router";
import { createClock } from "../../src/lib/clock.js";
import { resetCoverageCache } from "../../src/lib/coverage.js";
import { resetFaultCache } from "../../src/lib/faults.js";
import { API, CLOCK, MARKS, MY_REGIONS, SETTINGS, THEME } from "../../src/lib/keys.js";
import { createMarks, MARK_TERMS } from "../../src/lib/marks.js";
import { createMyRegions } from "../../src/lib/my-regions.js";
import { createSettings, SETTINGS_KEY, type SettingsStore } from "../../src/lib/settings.js";
import { EXAMPLE_MARKS } from "../../src/lib/tour-steps.js";
import { createAppRouter } from "../../src/router.js";
import { fakeApi } from "../support/api.js";
import { stubCanvas } from "../support/canvas.js";
import { fakeTheme, NOW } from "../support/mount.js";
import { memoryStorage, myRegion } from "../support/my-regions.js";
import { stubWorld } from "../support/world.js";

function settingsWith(headerButtons: "words" | "icons", customRegions = false): SettingsStore {
  const s = createSettings(null);
  s.set({ ...s.current.value, headerButtons, labs: { customRegions } });
  return s;
}

async function mountApp(
  settings: SettingsStore,
  marks = 0,
  names: readonly string[] = ["Cascadia", "Pacific Northwest"],
): Promise<{ w: VueWrapper; router: Router }> {
  stubWorld();
  stubCanvas();
  const router = createAppRouter(createMemoryHistory());
  await router.push("/");
  const store = createMarks(null);
  for (const d of EXAMPLE_MARKS.slice(0, marks)) store.add(d);
  const regions = createMyRegions(null);
  for (const name of names) regions.save(myRegion({ name }));
  const Root = defineComponent({
    setup() {
      provide(API, fakeApi());
      provide(MARKS, store);
      provide(
        CLOCK,
        createClock(1e9, () => NOW),
      );
      provide(THEME, fakeTheme());
      provide(SETTINGS, settings);
      provide(MY_REGIONS, regions);
      return () => h(RouterView);
    },
  });
  const w = mount(Root, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
  return { w, router };
}

const pageButtons = (w: VueWrapper) => w.findAll("nav[aria-label=Page] button");
/** The header's page, manual and marks buttons, in the order they are laid out. */
function laidOut(w: VueWrapper): string[] {
  const grp = w.find("header .pagesgrp .grp").element;
  return [...grp.children]
    .map((c) => ({ c, order: Number(getComputedStyle(c).order) || 0 }))
    .sort((a, b) => a.order - b.order)
    .map(({ c }) => c.getAttribute("aria-label") ?? "");
}

describe("the compact header", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetFaultCache();
    resetCoverageCache();
    document.body.innerHTML = "";
  });

  it("H1: by default the buttons read in words, Field manual before Marks", async () => {
    const { w } = await mountApp(createSettings(null));
    expect(w.find("header").classes()).not.toContain("icons");
    expect(pageButtons(w).map((b) => b.text())).toEqual([
      "Active Earth",
      "Earthquakes",
      "Volcanoes",
      "Space",
    ]);
    expect(w.find("header svg.hicon").exists()).toBe(false);
    expect(laidOut(w)).toEqual(["Page", "Field manual", MARK_TERMS.title]);
  });

  it("H2 H3 H5: in icons each button shows its glyph, is named and hinted, Marks keeps its count and comes first", async () => {
    const { w } = await mountApp(settingsWith("icons"), 3);
    expect(w.find("header").classes()).toContain("icons");
    for (const b of pageButtons(w)) {
      expect(b.find("svg.hicon").exists()).toBe(true);
      expect(b.text()).toBe("");
    }
    expect(pageButtons(w).map((b) => b.attributes("aria-label"))).toEqual([
      "Active Earth",
      "Earthquakes",
      "Volcanoes",
      "Space",
    ]);
    expect(pageButtons(w).map((b) => b.attributes("data-hint")?.split(" · ")[0])).toEqual([
      "Active Earth",
      "Earthquakes",
      "Volcanoes",
      "Space",
    ]);
    const manual = w.find("[data-tour=manual]");
    expect(manual.find("svg.hicon").exists()).toBe(true);
    expect(manual.text()).toBe("");
    expect(manual.attributes("aria-label")).toBe("Field manual");
    const marks = w.find(".marks-btn");
    expect(marks.find("svg.hicon").exists()).toBe(true);
    expect(marks.text()).toBe("3");
    expect(marks.attributes("aria-label")).toBe(`${MARK_TERMS.noun} · 3`);
    expect(laidOut(w)).toEqual(["Page", MARK_TERMS.title, "Field manual"]);
  });

  it("H2: a glyph does what its word did", async () => {
    const { w, router } = await mountApp(settingsWith("icons"));
    await pageButtons(w)[2]?.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toMatch(/^\/volcanoes/);
    await w.find("[data-tour=manual]").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/manual");
    expect(w.find("[data-tour=manual]").attributes("aria-current")).toBe("page");
  });

  it("H4: region tabs show glyphs, hinted with their window; a reader's region shows a short name", async () => {
    const { w } = await mountApp(settingsWith("icons", true));
    const tabs = w.findAll(".tabs [role=tab]");
    const global = tabs.find((t) => t.attributes("aria-label") === "Global");
    expect(global?.find("svg.hicon").exists()).toBe(true);
    expect(global?.attributes("data-hint")).toMatch(/^Global · M[\d.]+\+ · \d+ d · /);
    expect(global?.find(".tname").exists()).toBe(false);
    const wc = tabs.find((t) => t.attributes("aria-label") === "West Coast US");
    expect(wc?.find("svg.hicon").exists()).toBe(true);
    const mine = tabs.filter((t) => t.classes("mine")).map((t) => t.find(".short").text());
    expect(mine).toEqual(["CAS", "PN"]);
    const add = w.find(".tabs .newregion");
    expect(add.find("svg.hicon").exists()).toBe(true);
    expect(add.text()).toBe("");
    expect(add.attributes("aria-label")).toBe("New region");
    expect(add.attributes("data-hint")).toMatch(/^New region · /);
  });

  it("H4: with more regions than fit, More shows its glyph and how many it holds", async () => {
    const { w } = await mountApp(settingsWith("icons", true), 0, ["Cascadia", "Alaska", "Kuril"]);
    const more = w.find(".tabs .more");
    expect(more.find("svg.hicon").exists()).toBe(true);
    expect(more.attributes("aria-label")).toBe("More regions");
    expect(more.find(".short").text()).toBe("1");
  });

  it("H8: the choice is made in Settings, kept in tectonic.settings, and an unknown value reads as words", async () => {
    const storage = memoryStorage();
    const settings = createSettings(storage);
    const { w } = await mountApp(settings);
    await w.find(".settings-btn").trigger("click");
    const row = w.find("[data-tour='settings.header']");
    await row
      .findAll("button")
      .find((b) => b.text() === "Icons")
      ?.trigger("click");
    expect(w.find("header").classes()).toContain("icons");
    expect(JSON.parse(storage.getItem(SETTINGS_KEY) ?? "{}")).toMatchObject({
      headerButtons: "icons",
    });
    expect(createSettings(storage).current.value.headerButtons).toBe("icons");
    storage.setItem(SETTINGS_KEY, JSON.stringify({ headerButtons: "glyphs" }));
    expect(createSettings(storage).current.value.headerButtons).toBe("words");
  });
});
