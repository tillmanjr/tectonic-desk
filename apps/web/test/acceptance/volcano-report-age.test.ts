// Acceptance tests for dating the weekly volcano report (the volcano backlog of 2026-12-21, now in git history,
// item 1). The report's `week` is its publication date; it covers the seven days before.
import type { ApiVolcanoReport } from "@tectonic/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import VolcanoTiles from "../../src/components/VolcanoTiles.vue";
import { fakeApi } from "../support/api.js";
import { makeContext, mountWith } from "../support/mount.js";

const report = (week: string): ApiVolcanoReport => ({
  id: 1,
  number: 211060,
  name: "Etna",
  week: `${week}T00:00:00.000Z`,
  category: "new",
  title: "Etna (Italy) - New Activity/Unrest",
  body: "<p>Strombolian activity resumed at the SE Crater.</p>",
  url: "https://volcano.si.edu/volcano.cfm?vn=211060",
  fetchedAt: `${week}T01:00:00.000Z`,
});

async function tile(week: string, now: string, refresh: "ok" | "fails" = "ok") {
  const api = fakeApi({
    volcanoReports: vi.fn().mockResolvedValue({ weeks: 4, reports: [report(week)] }),
  });
  const ctx = await makeContext({ api, now: new Date(now), volcanoes: true });
  if (refresh === "fails") {
    vi.mocked(api.volcanoReports).mockRejectedValue(new Error("reports down"));
    await ctx.volcanoes.refreshLive();
  }
  return mountWith(VolcanoTiles, ctx).find(".stat:last-child");
}

describe("the weekly report says how old it is", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });
  it("names the week and says it is out of date when the newest held is from October (1)", async () => {
    const t = await tile("2026-10-15", "2026-12-21T12:00:00Z");
    expect(t.text()).toContain("report for 8–14 October 2026");
    expect(t.text()).toContain("out of date");
    expect(t.text()).not.toContain("latest");
  });
  it("names the week with no warning when it is at most 8 days old (2)", async () => {
    const t = await tile("2026-12-17", "2026-12-25T00:00:00Z");
    expect(t.text()).toContain("report for 10–16 December 2026");
    expect(t.text()).not.toContain("out of date");
  });
  it("still shows what is held, dated, when every fetch failed, and never calls it current (3)", async () => {
    const t = await tile("2026-10-15", "2026-12-21T12:00:00Z", "fails");
    expect(t.find(".v").text()).toBe("1");
    expect(t.text()).toContain("report for 8–14 October 2026");
    expect(t.text()).toContain("out of date");
  });
});
