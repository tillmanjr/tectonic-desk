// Acceptance tests for fixed depths (docs/superpowers/specs/2026-12-15-fixed-depths-design.md).
// Each test names the scenario numbers it covers.
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import type { ApiDepthType, ApiEvent } from "@tectonic/shared";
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

const at = (id: string, depthKm: number, depthType: string | null, place: string): ApiEvent =>
  event({ id, depthKm, depthType, place, types: ["origin"], latitude: 0, longitude: 0 });

const pde33 = at("pde33", 33, null, "PDE thirty-three");
const loc10 = at("loc10", 10, "from location", "Located ten");
const assigned = at("assigned", 5.1, "operator assigned", "Assigned five point one");
const free = at("free", 41.2, null, "Free forty-one");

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

const apiWith = (list: ApiEvent[], depthType?: ApiClient["depthType"]): ApiClient =>
  fakeApi({
    events: vi.fn().mockResolvedValue(listOf(list)),
    event: vi.fn().mockImplementation((id: string) => {
      const e = list.find((x) => x.id === id);
      return Promise.resolve({
        ...e,
        firstSeen: "2026-10-12T05:00:00.000Z",
        lastSeen: "2026-10-12T05:00:00.000Z",
        detailCheckedUpdated: null,
        usgs: {},
      });
    }),
    ...(depthType ? { depthType } : {}),
  });

const statuses = (w: VueWrapper): string[] =>
  w
    .findAll("[data-layer=events] circle")
    .map((c) => c.attributes("data-depth") ?? "")
    .sort();

async function openRow(w: VueWrapper, place: string): Promise<void> {
  const row = w.findAll("tbody tr").find((r) => r.text().includes(place));
  if (!row) throw new Error(`no row for ${place}`);
  await row.trigger("click");
  await flushPromises();
}

const depthLine = (w: VueWrapper): string => {
  const dd = w.findAll(".detail dt").find((d) => d.text() === "Depth")?.element.nextElementSibling;
  return (dd?.textContent ?? "").replace(/\s+/g, " ").trim();
};

describe("fixed depths", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetFaultCache();
    resetCoverageCache();
    document.body.innerHTML = "";
  });

  it("F1 F2 F3 F9 F10: hollow markers, table chips and a legend row for fixed and conventional depths", async () => {
    const w = await mountApp(apiWith([pde33, loc10, assigned, free]));
    expect(statuses(w)).toEqual(["computed", "computed", "conventional", "fixed"]);
    const hollow = w
      .findAll("[data-layer=events] circle")
      .filter((c) => c.attributes("fill-opacity") === "0");
    expect(hollow).toHaveLength(2);
    expect(w.find(".legend .fixedrow").text()).toContain("fixed or conventional depth");
    expect(w.findAll("tbody .dchip.hollow")).toHaveLength(2);
  });

  it("F9: no legend row while every plotted depth is computed", async () => {
    const w = await mountApp(apiWith([loc10, free]));
    expect(w.find(".legend .fixedrow").exists()).toBe(false);
    expect(w.findAll("tbody .dchip.hollow")).toHaveLength(0);
  });

  it("F4: a conventional depth reads as probably fixed at once, then as ComCat states it", async () => {
    let answer: (v: ApiDepthType) => void = () => undefined;
    const depthType = vi.fn().mockReturnValue(
      new Promise<ApiDepthType>((resolve) => {
        answer = resolve;
      }),
    );
    const w = await mountApp(apiWith([pde33, loc10], depthType));
    await openRow(w, "PDE thirty-three");
    expect(depthType).toHaveBeenCalledWith("pde33");
    expect(depthLine(w)).toBe("33.0 km · shallow (<70 km) · conventional value, probably fixed");
    answer({ depthType: "operator assigned" });
    await flushPromises();
    expect(depthLine(w)).toBe("33.0 km · shallow (<70 km) · fixed (operator assigned)");
  });

  it("F2 F8: a known type needs no lookup; ComCat giving none, or failing, leaves the rule", async () => {
    const depthType = vi
      .fn()
      .mockResolvedValueOnce({ depthType: "none" })
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValueOnce({ depthType: "none" })
      .mockResolvedValueOnce({ depthType: null });
    const official = at("official", 35, "none", "Official thirty-five");
    const w = await mountApp(apiWith([pde33, loc10, free, official], depthType));

    // A stored none needs no lookup either.
    await openRow(w, "Official thirty-five");
    expect(depthLine(w)).toBe(
      "35.0 km · shallow (<70 km) · conventional value, probably fixed · ComCat gives no depth type",
    );

    await openRow(w, "Located ten");
    expect(depthType).not.toHaveBeenCalled();
    expect(depthLine(w)).toBe("10.0 km · shallow (<70 km) · from location");

    await openRow(w, "PDE thirty-three");
    expect(depthLine(w)).toBe(
      "33.0 km · shallow (<70 km) · conventional value, probably fixed · ComCat gives no depth type",
    );

    await openRow(w, "Free forty-one");
    expect(depthLine(w)).toBe("41.2 km · shallow (<70 km)");

    // Reopening uses the answer already given.
    await openRow(w, "PDE thirty-three");
    expect(depthLine(w)).toBe(
      "33.0 km · shallow (<70 km) · conventional value, probably fixed · ComCat gives no depth type",
    );
    expect(depthType).toHaveBeenCalledTimes(2);

    // A failed lookup is tried again on the next open.
    await openRow(w, "Free forty-one");
    expect(depthLine(w)).toBe("41.2 km · shallow (<70 km) · ComCat gives no depth type");
    expect(depthType).toHaveBeenCalledTimes(3);
  });

  it("F7: an answer for one depth is not reused once the event's depth has moved", async () => {
    const depthType = vi
      .fn()
      .mockResolvedValueOnce({ depthType: "operator assigned" })
      .mockResolvedValueOnce({ depthType: null });
    const moved = { ...pde33, depthKm: 12.3 };
    const list = [pde33, loc10];
    const api = apiWith(list, depthType);
    const w = await mountApp(api);
    await openRow(w, "PDE thirty-three");
    expect(depthLine(w)).toBe("33.0 km · shallow (<70 km) · fixed (operator assigned)");
    await openRow(w, "Located ten");
    // The catalog revised the depth meanwhile; the stored type was cleared.
    list[0] = moved;
    await openRow(w, "PDE thirty-three");
    expect(depthLine(w)).toBe("12.3 km · shallow (<70 km)");
    expect(depthType).toHaveBeenCalledTimes(2);
  });
});
