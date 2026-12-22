// Acceptance tests: a USGS entry without a GVP number is an observatory's range-wide bulletin,
// not a volcano (the Cascades backlog of 2026-12-21, item 5, now in git history).
import type { ApiVolcanoStatus } from "@tectonic/shared";
import { describe, expect, it, vi } from "vitest";
import VolcanoCards from "../../src/components/VolcanoCards.vue";
import VolcanoTiles from "../../src/components/VolcanoTiles.vue";
import { fakeApi } from "../support/api.js";
import { makeContext, mountWith } from "../support/mount.js";
import { status } from "../support/volcanoes.js";

const cascades = (level: string, color: string): ApiVolcanoStatus =>
  status({
    id: 50,
    key: "cas",
    number: null,
    name: "Cascade Range",
    kind: "bulletin",
    level,
    color,
    url: "https://volcanoes.usgs.gov/hans-public/notice/DOI-USGS-CVO-2026-12-18T16:44:49+00:00",
    noticeAt: "2026-12-18T16:44:49.000Z",
    observedAt: "2026-12-18T16:50:00.000Z",
  });
const kilauea = status({ id: 1, level: "WATCH", color: "ORANGE" });
const unnumbered = status({
  id: 60,
  source: "geonet",
  key: "someisland",
  number: null,
  name: "Some Island",
  level: "2",
  color: "YELLOW",
});

async function page(statuses: ApiVolcanoStatus[], changes: ApiVolcanoStatus[] = []) {
  const api = fakeApi({
    volcanoStatus: vi.fn().mockResolvedValue({ generatedAt: "x", statuses }),
    volcanoChanges: vi.fn().mockResolvedValue({ days: 7, changes }),
  });
  const ctx = await makeContext({ api, now: new Date("2026-12-21T12:00:00Z"), volcanoes: true });
  return { ctx, cards: mountWith(VolcanoCards, ctx), tiles: mountWith(VolcanoTiles, ctx) };
}

describe("a range-wide bulletin is listed as one, and counted nowhere", () => {
  it("appears under the cards as a bulletin with its notice link, never as a card", async () => {
    const { cards } = await page([kilauea, cascades("NORMAL", "GREEN")]);
    const line = cards.find(".bulletins");
    expect(line.text().replace(/\s+/g, " ")).toContain(
      "Range bulletins: Cascade Range · CVO update · USGS Normal · Green · 2026-12-18",
    );
    expect(line.find("a").attributes("href")).toContain("DOI-USGS-CVO-2026-12-18");
    expect(cards.findAll(".vcard").map((c) => c.text())).not.toContainEqual(
      expect.stringContaining("Cascade Range"),
    );
  });
  it("adds to no volcano count, even above normal", async () => {
    const { tiles, cards } = await page(
      [kilauea, cascades("ADVISORY", "YELLOW")],
      [cascades("ADVISORY", "YELLOW")],
    );
    const values = tiles.findAll(".stat .v").map((v) => v.text());
    expect(values[0]).toBe("1");
    expect(cards.findAll(".vcard")).toHaveLength(1);
  });
  it("dates a bulletin without a notice by when it was seen, with no link", async () => {
    const bare = { ...cascades("NORMAL", "GREEN"), url: null, noticeAt: null };
    const line = (await page([bare])).cards.find(".bulletins");
    expect(line.text()).toContain("Cascade Range · USGS Normal · Green · 2026-12-18");
    expect(line.find("a").exists()).toBe(false);
  });
  it("leaves a GeoNet volcano without a GVP number listed and counted as a volcano", async () => {
    const { tiles, cards } = await page([unnumbered]);
    expect(tiles.findAll(".stat .v").map((v) => v.text())[1]).toBe("1");
    expect(cards.find(".vcard").text()).toContain("Some Island");
    expect(cards.find(".bulletins").exists()).toBe(false);
  });
});
