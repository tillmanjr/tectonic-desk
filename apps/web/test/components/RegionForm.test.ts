import type { MyRegion } from "@tectonic/shared";
import { describe, expect, it } from "vitest";
import RegionForm from "../../src/components/RegionForm.vue";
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
