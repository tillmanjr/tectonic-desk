import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import RegionsIO from "../../src/components/RegionsIO.vue";
import { makeContext, mountWith } from "../support/mount.js";
import { myRegion } from "../support/my-regions.js";

async function pick(w: ReturnType<typeof mountWith>, text: string | null) {
  const input = w.find<HTMLInputElement>("input[type=file]");
  const files = text === null ? [] : [new File([text], "regions.json")];
  Object.defineProperty(input.element, "files", { value: files, configurable: true });
  await input.trigger("change");
  await flushPromises();
}

describe("RegionsIO", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("downloads the reader's regions as a dated JSON file", async () => {
    const ctx = await makeContext();
    ctx.myRegions.save(myRegion({ name: "Cascadia" }));
    const create = vi.fn<(blob: Blob) => string>(() => "blob:regions");
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      expect(this.download).toBe("tectonic-regions-2026-10-13.json");
    });
    const w = mountWith(RegionsIO, ctx);
    await w.find(".export").trigger("click");
    expect(click).toHaveBeenCalledTimes(1);
    const blob = create.mock.calls[0]?.[0];
    if (!(blob instanceof Blob)) throw new Error("no blob");
    expect(await blob.text()).toContain("Cascadia");
    expect(revoke).toHaveBeenCalledWith("blob:regions");
  });

  it("#17 imports, reports, and lets the reader settle each region that differs", async () => {
    const ctx = await makeContext();
    const a = ctx.myRegions.save(myRegion({ name: "Mine" }));
    const b = ctx.myRegions.save(myRegion({ name: "Other" }));
    const w = mountWith(RegionsIO, ctx);
    const click = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => undefined);
    await w.find(".import").trigger("click");
    expect(click).toHaveBeenCalledTimes(1);
    const file = {
      regions: [
        { ...a, name: "Theirs" },
        { ...b, name: "Theirs too" },
        { ...myRegion({ name: "New" }), id: "my-new" },
      ],
    };
    await pick(w, JSON.stringify(file));
    expect(w.find(".io-result").text()).toBe("Added 1 region · 2 differ from yours");
    expect(w.findAll(".io-conflict").map((c) => c.find("span").text())).toEqual([
      "Mine differs in the file",
      "Other differs in the file",
    ]);
    await w.find(".io-conflict .take-theirs").trigger("click");
    expect(ctx.myRegions.find(a.id)?.name).toBe("Theirs");
    await w.find(".io-conflict .keep-mine").trigger("click");
    expect(ctx.myRegions.find(b.id)?.name).toBe("Other");
    expect(w.findAll(".io-conflict")).toHaveLength(0);
    await pick(
      w,
      JSON.stringify({
        regions: [
          ctx.myRegions.find(a.id),
          { ...myRegion(), id: "my-z" },
          { ...myRegion(), id: "my-y" },
        ],
      }),
    );
    expect(w.find(".io-result").text()).toBe("Added 2 regions · 1 already here");
  });

  it("names a file without regions, and ignores an empty pick", async () => {
    const ctx = await makeContext();
    const w = mountWith(RegionsIO, ctx);
    await pick(w, null);
    expect(w.find(".io-result").exists()).toBe(false);
    await pick(w, "{}");
    expect(w.find(".io-result").text()).toBe("Not a regions file");
  });

  it("names a conflict by the imported name once the region here is gone", async () => {
    const ctx = await makeContext();
    const a = ctx.myRegions.save(myRegion({ name: "Mine" }));
    const w = mountWith(RegionsIO, ctx);
    await pick(w, JSON.stringify({ regions: [{ ...a, name: "Theirs" }] }));
    expect(w.find(".io-result").text()).toBe("Added 0 regions · 1 differs from yours");
    ctx.myRegions.remove(a.id);
    await flushPromises();
    expect(w.find(".io-conflict span").text()).toBe("Theirs differs in the file");
  });
});
