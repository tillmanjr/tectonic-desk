import { describe, expect, it } from "vitest";
import VolcanoCards from "../../src/components/VolcanoCards.vue";
import { makeContext, mountWith } from "../support/mount.js";

describe("VolcanoCards", () => {
  it("holds one placeholder row before the live status loads, when no row count is set (P4)", async () => {
    // The volcano store is left unloaded, as it is while its first status request is in flight.
    const w = mountWith(VolcanoCards, await makeContext());
    expect(w.findAll(".phrow.volcanoes")).toHaveLength(1);
    expect(w.find(".note").exists()).toBe(false);
  });
});
