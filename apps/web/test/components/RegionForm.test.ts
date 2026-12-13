import type { MyRegion } from "@tectonic/shared";
import { flushPromises } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import RegionForm from "../../src/components/RegionForm.vue";
import { resetFaultCache } from "../../src/lib/faults.js";
import { faultsTopology } from "../support/faults.js";
import { makeContext, mountWith } from "../support/mount.js";
import { myRegion } from "../support/my-regions.js";

const form = (w: ReturnType<typeof mountWith>) => w.findComponent(RegionForm);

describe("RegionForm", () => {
  it("titles a new region, says where its tab appears, and hides quake settings for volcanoes", async () => {
    const ctx = await makeContext();
    const w = mountWith(RegionForm, ctx, { initial: myRegion({ name: "" }) });
    expect(w.find("h2").text()).toBe("New region");
    expect(w.find(".rf-delete").exists()).toBe(false);
    expect(w.find(".content .hint").text()).toBe("Its tab appears on every page.");
    await w.find("[data-content=earthquakes]").trigger("click");
    expect(w.find(".content .hint").text()).toBe(
      "Its tab appears on Earthquakes and Active Earth.",
    );
    await w.find("[data-content=volcanoes]").trigger("click");
    expect(w.find(".content .hint").text()).toBe("Its tab appears on Volcanoes and Active Earth.");
    expect(w.find("#rf-mag").exists()).toBe(false);
  });

  it("describes the box while complete, and nothing while it is not", async () => {
    const ctx = await makeContext();
    const w = mountWith(RegionForm, ctx, { initial: myRegion() });
    expect(w.find(".size").text()).toBe("5.0° × 6.0° · map: conic conformal");
    await w.find("#rf-e").setValue("");
    expect(w.find(".size").text()).toBe("");
    await w.find("#rf-e").setValue("-74");
    expect(w.find(".size").text()).toBe("");
    await w.find("#rf-w").setValue("-180");
    await w.find("#rf-e").setValue("0");
    expect(w.find(".size").text()).toBe("180.0° × 6.0° · map: Natural Earth");
  });

  it("#2 shares its box with the map both ways, and clears it on close", async () => {
    const ctx = await makeContext();
    const w = mountWith(RegionForm, ctx, { initial: myRegion() });
    expect(ctx.regionDraft.box.value).toEqual(myRegion().bbox);
    await w.find("#rf-n").setValue("-30");
    expect(ctx.regionDraft.box.value?.maxLat).toBe(-30);
    // A half-typed edge leaves the drawn box alone.
    await w.find("#rf-n").setValue("-");
    expect(ctx.regionDraft.box.value?.maxLat).toBe(-30);
    ctx.regionDraft.set({ minLon: 1, minLat: 2, maxLon: 3, maxLat: 4 });
    await w.vm.$nextTick();
    const value = (k: string) => w.find<HTMLInputElement>(`#rf-${k}`).element.value;
    expect([value("w"), value("s"), value("e"), value("n")]).toEqual(["1", "2", "3", "4"]);
    // Setting the box it already shows, or none, changes nothing.
    await w.find("#rf-w").setValue("1.0");
    ctx.regionDraft.set({ minLon: 1, minLat: 2, maxLon: 3, maxLat: 4 });
    await w.vm.$nextTick();
    expect(value("w")).toBe("1.0");
    ctx.regionDraft.set(null);
    await w.vm.$nextTick();
    expect(value("w")).toBe("1.0");
    w.unmount();
    expect(ctx.regionDraft.box.value).toBeNull();
  });

  it("switches the fault and volcano choices back to all, and says when the traces will not load", async () => {
    resetFaultCache();
    const ctx = await makeContext();
    vi.mocked(ctx.api.geo).mockRejectedValue(new Error("down"));
    const bay = { minLon: -123, minLat: 37, maxLon: -121, maxLat: 38.5 };
    const initial: MyRegion = {
      ...myRegion({
        bbox: bay,
        faults: { mode: "near", ids: ["55-c"], km: 10 },
        volcanoes: { mode: "chosen", ids: [323010] },
      }),
      id: "my-bay",
    };
    const w = mountWith(RegionForm, ctx, { initial });
    await flushPromises();
    expect(w.find(".faultpick .hint").text()).toBe("The fault traces could not be loaded.");
    await w.find("[data-fmode=all]").trigger("click");
    await w.find("[data-vmode=all]").trigger("click");
    await w.find("form").trigger("submit");
    expect(w.findComponent(RegionForm).emitted("save")?.[0]?.[0]).toMatchObject({
      faults: { mode: "all" },
      volcanoes: { mode: "all" },
    });
    resetFaultCache();
  });

  it("#10 lists a fault section once though the file splits it by style class, and picks all its pieces", async () => {
    resetFaultCache();
    const ctx = await makeContext();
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
            { ...hayward, properties: { ...hayward.properties, id: "55-d", age: "latest" } },
          ],
        },
      },
    };
    vi.mocked(ctx.api.geo).mockResolvedValue(split);
    const bay = { minLon: -123, minLat: 37, maxLon: -121, maxLat: 38.5 };
    const w = mountWith(RegionForm, ctx, {
      initial: myRegion({ bbox: bay, faults: { mode: "near", ids: [], km: 10 } }),
    });
    await flushPromises();
    expect(w.findAll(".faultlist .fname").map((f) => f.text())).toEqual([
      "Hayward fault zone · Southern Hayward section",
      "Pleasanton fault",
    ]);
    await w.find("input[data-fault='55-c']").setValue(true);
    await w.find("form").trigger("submit");
    expect(w.findComponent(RegionForm).emitted("save")?.[0]?.[0]).toMatchObject({
      faults: { mode: "near", ids: ["55-c", "55-d"], km: 10 },
    });
    resetFaultCache();
  });

  it("unticks a fault and a volcano", async () => {
    resetFaultCache();
    const ctx = await makeContext();
    const bay = { minLon: -123, minLat: 37, maxLon: -121, maxLat: 39.5 };
    const initial: MyRegion = {
      ...myRegion({
        bbox: bay,
        faults: { mode: "near", ids: ["55-c"], km: 10 },
        volcanoes: { mode: "chosen", ids: [323010] },
      }),
      id: "my-bay",
    };
    const w = mountWith(RegionForm, ctx, { initial });
    await ctx.volcanoes.load();
    await flushPromises();
    // With an edge half-typed, the list holds to the last complete box.
    await w.find("#rf-w").setValue("");
    expect(w.findAll(".faultlist input").map((i) => i.attributes("data-fault"))).toEqual([
      "55-c",
      "238",
    ]);
    await w.find("#rf-w").setValue("-123");
    await w.find("input[data-fault='55-c']").setValue(false);
    await w.find("input[data-volcano='323010']").setValue(false);
    await w.find("form").trigger("submit");
    expect(w.find(".err").text()).toContain("Choose at least one fault");
    expect(w.find(".faultlist").classes()).toContain("bad");
    expect(w.find(".volclist").classes()).toContain("bad");
    resetFaultCache();
  });

  it("emits the edited region on save, cancel, and remove after confirming", async () => {
    const ctx = await makeContext();
    const initial: MyRegion = { ...myRegion({ name: "Arc" }), id: "my-arc" };
    const w = mountWith(RegionForm, ctx, { initial });
    expect(w.find("h2").text()).toBe("Edit region");
    await w.find("#rf-mag").setValue("3");
    await w.find("#rf-days").setValue("90");
    await w.find("form").trigger("submit");
    expect(form(w).emitted("save")?.[0]?.[0]).toEqual({ ...initial, minMag: 3, days: 90 });
    await w.find(".rf-cancel").trigger("click");
    expect(form(w).emitted("cancel")).toHaveLength(1);
    await w.find(".rf-delete button").trigger("click");
    await w.find(".rf-delete .yes").trigger("click");
    expect(form(w).emitted("remove")).toEqual([["my-arc"]]);
  });
});
