// Acceptance tests: a volcano's level is dated from when it began, not from its newest notice.
// Seen on production 2026-12-22: Kīlauea's card said "at this level since" a notice 5 h old,
// though it had been ADVISORY/YELLOW since 2026-12-14 21:48 UTC.
import { flushPromises } from "@vue/test-utils";
import type { ApiVolcanoStatus } from "@tectonic/shared";
import { describe, expect, it, vi } from "vitest";
import VolcanoCards from "../../src/components/VolcanoCards.vue";
import VolcanoDetail from "../../src/components/VolcanoDetail.vue";
import { fakeApi } from "../support/api.js";
import { makeContext, mountWith } from "../support/mount.js";
import { status } from "../support/volcanoes.js";

const SINCE = "2026-12-14T21:48:51.000Z";
const advisory = (id: number, observedAt: string, synopsis: string): ApiVolcanoStatus =>
  status({
    id,
    level: "ADVISORY",
    color: "YELLOW",
    synopsis,
    observedAt,
    noticeAt: observedAt,
    levelSince: SINCE,
  });
const latest = advisory(3, "2026-12-21T20:04:00.000Z", "The summit eruption is paused.");
const reissued = advisory(2, "2026-12-18T20:00:00.000Z", "Still paused.");
const began = advisory(1, SINCE, "Episode 58 ended.");

const api = () =>
  fakeApi({
    volcanoStatus: vi.fn().mockResolvedValue({ generatedAt: "x", statuses: [latest] }),
    volcanoChanges: vi.fn().mockResolvedValue({ days: 7, changes: [] }),
    volcano: vi
      .fn()
      .mockResolvedValue({ number: 332010, statuses: [latest, reissued, began], reports: [] }),
  });
const now = new Date("2026-12-22T01:30:00Z");

describe("a volcano's level is dated from when it began", () => {
  it("on its card, with the newest notice's synopsis", async () => {
    const ctx = await makeContext({ api: api(), now, volcanoes: true });
    const card = mountWith(VolcanoCards, ctx).find(".vcard");
    expect(card.text()).toContain("at this level since 2026-12-14 21:48 UTC");
    expect(card.text()).toContain("The summit eruption is paused.");
  });
  it("in the panel's history, where a reissued notice is not a new start", async () => {
    const ctx = await makeContext({ api: api(), now, volcanoes: true });
    const w = mountWith(VolcanoDetail, ctx);
    ctx.volcanoes.select(332010);
    await flushPromises();
    const rows = w.findAll(".statuslist li").map((li) => li.text().replace(/\s+/g, " "));
    expect(rows[0]).toContain("Advisory · Yellow, notice seen 2026-12-21 20:04 UTC");
    expect(rows[1]).toContain("Advisory · Yellow, notice seen 2026-12-18 20:00 UTC");
    expect(rows[2]).toContain("Advisory · Yellow since 2026-12-14 21:48 UTC");
    expect(rows.join()).not.toContain("since 2026-12-21");
  });
});
