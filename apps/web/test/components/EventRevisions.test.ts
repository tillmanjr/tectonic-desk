import { describe, expect, it } from "vitest";
import EventRevisions from "../../src/components/EventRevisions.vue";
import { event } from "../support/events.js";
import { makeContext, mountWith } from "../support/mount.js";

describe("EventRevisions", () => {
  it("renders nothing for a detail cached before revisions were sent", async () => {
    const ctx = await makeContext();
    const old = {
      ...event(),
      firstSeen: "2026-10-12T05:00:00.000Z",
      lastSeen: "2026-10-12T05:00:00.000Z",
      detailCheckedUpdated: null,
      usgs: {},
    };
    const w = mountWith(EventRevisions, ctx, { detail: old, depthType: null });
    expect(w.find(".revisions").exists()).toBe(false);
  });
});
