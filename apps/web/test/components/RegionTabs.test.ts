import { describe, expect, it } from "vitest";
import RegionTabs from "../../src/components/RegionTabs.vue";
import { toApiRegion } from "../../src/lib/my-regions.js";
import { makeContext, mountWith } from "../support/mount.js";
import { myRegion } from "../support/my-regions.js";

/** Custom regions are a Labs feature; these tests need it on. */
function labsOn(ctx: Awaited<ReturnType<typeof makeContext>>): void {
  ctx.settings.set({ ...ctx.settings.current.value, labs: { customRegions: true } });
}

describe("RegionTabs", () => {
  it("lists presets, marks the active one and emits picks", async () => {
    const ctx = await makeContext({ regionId: "wc" });
    const w = mountWith(RegionTabs, ctx, { page: "earthquakes" });
    const tabs = w.findAll("[role=tab]");
    expect(tabs.map((t) => t.text())).toEqual(["GlobalM4.5+ · 7 d", "West Coast USM2.5+ · 30 d"]);
    expect(tabs.map((t) => t.attributes("data-hint"))).toEqual([
      "M4.5+ · past 7 days",
      "M2.5+ · past 30 days",
    ]);
    expect(tabs.map((t) => t.attributes("aria-selected"))).toEqual(["false", "true"]);
    await tabs[0]?.trigger("click");
    expect(w.findComponent(RegionTabs).emitted("pick")).toEqual([["global"]]);
  });

  it("emits create and edit, labels volcano regions, and has no menu with nothing to put in it", async () => {
    const ctx = await makeContext();
    labsOn(ctx);
    const r = ctx.myRegions.save(myRegion({ name: "Arc", content: "volcanoes" }));
    ctx.catalog.setMine([toApiRegion(r)]);
    await ctx.catalog.setRegion(r.id);
    const w = mountWith(RegionTabs, ctx, { page: "active" });
    const tabs = w.findComponent(RegionTabs);
    expect(w.find(".mine small").text()).toBe("volcanoes");
    expect(w.find(".more").exists()).toBe(false);
    await w.find(".newregion").trigger("click");
    await w.find(".edit").trigger("click");
    expect(tabs.emitted("create")).toHaveLength(1);
    expect(tabs.emitted("edit")).toEqual([[r.id]]);
    await w.find(".mine").trigger("click");
    expect(tabs.emitted("pick")).toEqual([[r.id]]);
  });

  it("opens and closes the menu, unpins, and counts regions this page hides", async () => {
    const ctx = await makeContext();
    labsOn(ctx);
    const [a, , c] = ["A", "B", "C"].map((name) => ctx.myRegions.save(myRegion({ name })));
    ctx.myRegions.save(myRegion({ name: "V", content: "volcanoes" }));
    ctx.myRegions.pin(a?.id ?? "");
    const w = mountWith(RegionTabs, ctx, { page: "earthquakes" });
    await w.find(".more").trigger("click");
    expect(w.find(".regionmenu .mhint").text()).toBe(
      "1 more not shown on this page: what they show doesn't fit it.",
    );
    expect(w.find(".mrow.pinned .mname").text()).toBe("A");
    await w.find(`.mrow.pinned [data-pin="${a?.id ?? ""}"]`).trigger("click");
    expect(ctx.myRegions.pinned.value).toEqual([]);
    // A press inside the menu keeps it; one outside closes it.
    document
      .querySelector(".regionmenu")
      ?.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    await w.vm.$nextTick();
    expect(w.find(".regionmenu").exists()).toBe(true);
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    await w.vm.$nextTick();
    expect(w.find(".regionmenu").exists()).toBe(false);
    await w.find(".more").trigger("click");
    await w.find(".more").trigger("click");
    expect(w.find(".regionmenu").exists()).toBe(false);
    await w.find(".more").trigger("click");
    await w.find(`.regionmenu .mpick`).trigger("click");
    expect(w.findComponent(RegionTabs).emitted("pick")).toEqual([[c?.id]]);
    expect(w.find(".regionmenu").exists()).toBe(false);
    w.unmount();
  });

  it("drops tabs for ids the store no longer has", async () => {
    const ctx = await makeContext();
    labsOn(ctx);
    const a = ctx.myRegions.save(myRegion({ name: "A" }));
    ctx.myRegions.pin(a.id);
    const w = mountWith(RegionTabs, ctx, { page: "earthquakes" });
    expect(w.findAll(".mine")).toHaveLength(1);
    ctx.myRegions.remove(a.id);
    await w.vm.$nextTick();
    expect(w.findAll(".mine")).toHaveLength(0);
  });
});
