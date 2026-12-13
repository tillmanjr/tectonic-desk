import type { MyRegion } from "@tectonic/shared";
import { describe, expect, it } from "vitest";
import {
  copyOf,
  createMyRegions,
  MY_REGIONS_KEY,
  newDraft,
  parseMyRegions,
  projectionNameFor,
  regionsFileName,
  tabLayout,
  toApiRegion,
  type TabLayout,
} from "../../src/lib/my-regions.js";
import { memoryStorage, myRegion } from "../support/my-regions.js";

const ids = (rs: { id: string }[]): string[] => rs.map((r) => r.id);
let n = 0;
const seq = () => `r${String(++n)}`;

describe("my-regions store", () => {
  it("saves new regions under my- ids with trimmed names, and updates them in place", () => {
    const s = createMyRegions(null, seq);
    const a = s.save(myRegion({ name: "  Cascadia " }));
    expect(a.id).toMatch(/^my-r\d+$/);
    expect(a.name).toBe("Cascadia");
    const b = s.save({ ...a, name: "Cascadia margin" });
    expect(b.id).toBe(a.id);
    expect(s.list.value.map((r) => r.name)).toEqual(["Cascadia margin"]);
    expect(s.find(a.id)?.name).toBe("Cascadia margin");
    expect(s.find("my-none")).toBeUndefined();
  });

  it("persists, and reads back only well-formed regions", () => {
    const storage = memoryStorage();
    const s = createMyRegions(storage, seq);
    const a = s.save(myRegion({ name: "A" }));
    s.pin(a.id);
    s.used(a.id);
    const again = createMyRegions(storage);
    expect(again.list.value.map((r) => r.name)).toEqual(["A"]);
    expect(again.pinned.value).toEqual([a.id]);
    expect(again.recent.value).toEqual([a.id]);
    storage.setItem(MY_REGIONS_KEY, "{not json");
    expect(createMyRegions(storage).list.value).toEqual([]);
  });

  it("keeps working when storage throws", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("full");
      },
    };
    const s = createMyRegions(broken, seq);
    s.save(myRegion());
    expect(s.list.value).toHaveLength(1);
  });

  it("removes a region along with its pin and recency", () => {
    const s = createMyRegions(null, seq);
    const a = s.save(myRegion());
    s.pin(a.id);
    s.used(a.id);
    s.remove(a.id);
    expect(s.list.value).toEqual([]);
    expect(s.pinned.value).toEqual([]);
    expect(s.recent.value).toEqual([]);
  });

  it("pins at most two, ignores unknown ids, and unpins", () => {
    const s = createMyRegions(null, seq);
    const [a, b, c] = ["A", "B", "C"].map((name) => s.save(myRegion({ name })));
    expect([a, b, c].map((r) => s.pin(r?.id ?? ""))).toEqual([true, true, false]);
    expect(s.pin(a?.id ?? "")).toBe(true);
    expect(s.pin("my-none")).toBe(false);
    s.unpin(a?.id ?? "");
    expect(s.pinned.value).toEqual([b?.id]);
  });

  it("records recent use, newest first, for known regions only", () => {
    const s = createMyRegions(null, seq);
    const [a, b] = ["A", "B"].map((name) => s.save(myRegion({ name })));
    s.used(a?.id ?? "");
    s.used(b?.id ?? "");
    s.used(a?.id ?? "");
    s.used("wc");
    expect(s.recent.value).toEqual([a?.id, b?.id]);
  });
});

describe("tabLayout", () => {
  const rs = ["A", "B", "C", "D"].map((name, i) => ({
    ...myRegion({ name, content: i === 3 ? "volcanoes" : "everything" }),
    id: `my-${name.toLowerCase()}` as const,
  }));
  const view = (l: TabLayout) => ({
    inline: ids(l.inline),
    temp: l.temp?.id ?? null,
    more: ids(l.more),
    hidden: l.hidden,
  });
  it("puts pins first, fills to two with recent then saved order, and the rest in More", () => {
    expect(view(tabLayout(rs, [], [], null, "earthquakes"))).toEqual({
      inline: ids(rs.slice(0, 2)),
      temp: null,
      more: ["my-c"],
      hidden: 1,
    });
    expect(view(tabLayout(rs, ["my-c"], ["my-b", "my-a"], null, "active"))).toEqual({
      inline: ["my-c", "my-b"],
      temp: null,
      more: ["my-a", "my-d"],
      hidden: 0,
    });
  });
  it("keeps volcano-only regions for the Volcanoes page", () => {
    const quakesOnly = { ...myRegion({ content: "earthquakes" }), id: "my-q" as const };
    expect(view(tabLayout([quakesOnly, ...rs], [], [], null, "volcanoes"))).toEqual({
      inline: ["my-a", "my-b"],
      temp: null,
      more: ["my-c", "my-d"],
      hidden: 1,
    });
  });
  it("shows an active region from More as a temporary tab, and never a preset", () => {
    expect(tabLayout(rs, ["my-a", "my-b"], [], "my-c", "earthquakes").temp?.id).toBe("my-c");
    expect(tabLayout(rs, ["my-a", "my-b"], [], "my-a", "earthquakes").temp).toBeNull();
    expect(tabLayout(rs, [], [], "wc", "earthquakes").temp).toBeNull();
  });
});

describe("conversions and files", () => {
  it("makes an ApiRegion with a subtitle that suits the content", () => {
    const r: MyRegion = { ...myRegion({ name: "Ñuble", minMag: 3, days: 60 }), id: "my-x" };
    expect(toApiRegion(r)).toEqual({
      id: "my-x",
      name: "Ñuble",
      subtitle: "Your region · M3+ · past 60 days",
      minMag: 3,
      days: 60,
      bbox: r.bbox,
    });
    expect(toApiRegion({ ...r, content: "volcanoes" }).subtitle).toBe("Your region · volcanoes");
  });

  it("#18 #19 names the projection: conic up to 60° on the longest side, Natural Earth beyond", () => {
    const b = (w: number, s: number, e: number, n: number) => ({
      minLon: w,
      minLat: s,
      maxLon: e,
      maxLat: n,
    });
    expect(projectionNameFor(b(0, 0, 60, 10))).toBe("conic conformal");
    expect(projectionNameFor(b(0, 0, 61, 10))).toBe("Natural Earth");
    expect(projectionNameFor(b(0, -31, 10, 30))).toBe("Natural Earth");
    expect(projectionNameFor(b(170, 0, -170, 10))).toBe("conic conformal");
  });

  it("drafts a new region over the given box, or a default one", () => {
    const box = { minLon: 1, minLat: 2, maxLon: 3, maxLat: 4 };
    expect(newDraft(box, 150)).toEqual(myRegion({ name: "", bbox: box }));
    // On the global map, a box in the middle of the view, where the open form leaves it visible.
    expect(newDraft(null, 150).bbox).toEqual({ minLon: 140, minLat: 25, maxLon: 160, maxLat: 45 });
    expect(newDraft(null, 175).bbox).toMatchObject({ minLon: 165, maxLon: -175 });
    expect(newDraft(null, -175).bbox).toEqual({
      minLon: 175,
      minLat: 25,
      maxLon: -165,
      maxLat: 45,
    });
  });

  it("copies a region deeply, sharing nothing with the original", () => {
    const r: MyRegion = {
      ...myRegion({
        faults: { mode: "near", ids: ["6"], km: 10 },
        volcanoes: { mode: "chosen", ids: [1] },
      }),
      id: "my-x",
    };
    const c = copyOf(r);
    expect(c).toEqual(r);
    expect(c.bbox).not.toBe(r.bbox);
    expect(c.faults).not.toBe(r.faults);
    expect(c.volcanoes).not.toBe(r.volcanoes);
    const plain: MyRegion = { ...myRegion(), id: "my-y" };
    expect(copyOf(plain)).toEqual(plain);
  });

  it("names the export after the date", () => {
    expect(regionsFileName(new Date("2026-12-12T10:00:00Z"))).toBe(
      "tectonic-regions-2026-12-12.json",
    );
  });

  it("parses a document, dropping malformed regions, pins and recents", () => {
    const good = { ...myRegion({ name: "A" }), id: "my-a" };
    const raw = JSON.stringify({
      v: 1,
      regions: [
        good,
        { ...good, id: "wc" },
        { ...good, id: "my-b", name: 4 },
        { ...good, id: "my-c", bbox: { minLon: "x" } },
        { ...good, id: "my-d", content: "plates" },
        { ...good, id: "my-e", faults: { mode: "near", ids: [1], km: 10 } },
        { ...good, id: "my-f", volcanoes: { mode: "chosen", ids: ["x"] } },
        { ...good, id: "my-g", faults: { mode: "near", ids: ["6"], km: 10 } },
        { ...good, id: "my-h", volcanoes: { mode: "chosen", ids: [1] } },
        { ...good, id: "my-i", faults: { mode: "odd" } },
        { ...good, id: "my-j", minMag: "3" },
        { ...good, id: "my-k", bbox: 3 },
        { ...good, id: "my-l", faults: null },
        { ...good, id: "my-m", volcanoes: "all" },
        { ...good, id: "my-n", volcanoes: { mode: "odd" } },
        null,
      ],
      pinned: ["my-a", "my-zz", 3],
      recent: "nope",
    });
    const doc = parseMyRegions(raw);
    expect(ids(doc.regions)).toEqual(["my-a", "my-g", "my-h"]);
    expect(doc.pinned).toEqual(["my-a"]);
    expect(doc.recent).toEqual([]);
    expect(parseMyRegions(null).regions).toEqual([]);
    expect(parseMyRegions("[]").regions).toEqual([]);
    expect(parseMyRegions('{"regions":3}').regions).toEqual([]);
  });

  it("#17 imports by merging on id, and reports regions that differ as conflicts", () => {
    const s = createMyRegions(null, seq);
    const mine = s.save(myRegion({ name: "Mine" }));
    const same = s.save(myRegion({ name: "Same" }));
    const exported = s.exportText(new Date("2026-12-12T00:00:00Z"));
    expect(JSON.parse(exported)).toMatchObject({ v: 1, exported: "2026-12-12T00:00:00.000Z" });
    const theirs = {
      v: 1,
      regions: [{ ...mine, name: "Theirs" }, same, { ...myRegion({ name: "New" }), id: "my-new" }],
    };
    const report = s.importText(JSON.stringify(theirs));
    expect(report).toEqual({ added: 1, same: 1, conflicts: [{ ...mine, name: "Theirs" }] });
    expect(s.list.value.map((r) => r.name)).toEqual(["Mine", "Same", "New"]);
    s.resolve({ ...mine, name: "Theirs" }, "theirs");
    expect(s.find(mine.id)?.name).toBe("Theirs");
    s.resolve({ ...mine, name: "Other" }, "mine");
    expect(s.find(mine.id)?.name).toBe("Theirs");
    expect(s.importText("garbage")).toEqual({ added: 0, same: 0, conflicts: [] });
  });
});
