// Acceptance test for dating the GVP reference data (the volcano backlog of 2026-12-21, now in git history,
// item 4): the fixture's files were pulled on 2026-10-17.
import { flushPromises } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import VolcanoDetail from "../../src/components/VolcanoDetail.vue";
import VolcanoTable from "../../src/components/VolcanoTable.vue";
import { makeContext, mountWith } from "../support/mount.js";

describe("the GVP reference data shows its date", () => {
  it("in the volcano panel's eruption record", async () => {
    const ctx = await makeContext({ volcanoes: true });
    const w = mountWith(VolcanoDetail, ctx);
    ctx.volcanoes.select(332010);
    await flushPromises();
    expect(w.find("[data-tour='volcano.eruptions']").text()).toContain(
      "GVP data as of 17 October 2026",
    );
  });
  it("in the volcano table", async () => {
    const ctx = await makeContext({ volcanoes: true });
    const w = mountWith(VolcanoTable, ctx);
    expect(w.text()).toContain("GVP data as of 17 October 2026");
  });
  it("nowhere while the files have not loaded", async () => {
    const ctx = await makeContext();
    const w = mountWith(VolcanoTable, ctx);
    expect(w.text()).not.toContain("GVP data as of");
  });
});
