import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { toApiVolcanoStatus } from "../../src/api/serialize.js";
import { getRun } from "../../src/repositories/ingest-runs.js";
import { syncVolcanoReports, syncVolcanoStatus } from "../../src/ingest/volcanoes.js";
import { listReports, reportsFor, upsertReports } from "../../src/repositories/volcano-reports.js";
import {
  latestStatuses,
  recordStatuses,
  statusChanges,
  statusHistory,
} from "../../src/repositories/volcano-status.js";
import { VolcanoHttpError } from "../../src/volcano/client.js";
import { parseGeonet, parseHans, parseWeeklyReport } from "../../src/volcano/parse.js";
import { recordingLogger } from "../support/fixtures.js";
import {
  geonetVal,
  hansElevated,
  hansMonitored,
  stubVolcano,
  weeklyRss,
} from "../support/volcano-stub.js";
import { dockerAvailable, startPostgres, type TestDb } from "../setup/postgres.js";

const docker = await dockerAvailable();
const t0 = new Date("2026-10-17T00:00:00Z");
const t1 = new Date("2026-10-17T00:15:00Z");
const t2 = new Date("2026-10-17T00:30:00Z");

describe.skipIf(!docker)("volcano repositories and jobs", () => {
  let t: TestDb;
  beforeAll(async () => {
    t = await startPostgres();
  });
  afterAll(async () => {
    await t.stop();
  });
  beforeEach(async () => {
    await t.truncate();
  });

  it("records only changes of level, colour or notice, and reads the latest, windows and history", async () => {
    const first = [...parseHans(hansMonitored, hansElevated, t0), ...parseGeonet(geonetVal, t0)];
    expect((await recordStatuses(t.db, first)).inserted).toBe(20);
    const again = [...parseHans(hansMonitored, hansElevated, t1), ...parseGeonet(geonetVal, t1)];
    expect((await recordStatuses(t.db, again)).inserted).toBe(0);
    const changed = again.map((s) =>
      s.key === "311120"
        ? { ...s, level: "WARNING", color: "RED", observedAt: t2 }
        : s.key === "whiteisland"
          ? { ...s, noticeAt: new Date("2026-10-17T00:20:00Z"), observedAt: t2 }
          : { ...s, observedAt: t2 },
    );
    expect((await recordStatuses(t.db, changed)).inserted).toBe(2);
    const latest = await latestStatuses(t.db);
    expect(latest).toHaveLength(20);
    expect(latest.find((r) => r.key === "311120")).toMatchObject({
      level: "WARNING",
      color: "RED",
    });
    // The reissued White Island notice is kept but is not a change (backlog 2026-12-21, item 3).
    expect((await statusChanges(t.db, t2)).map((r) => r.key)).toEqual(["311120"]);
    expect(await statusChanges(t.db, t0)).toHaveLength(1);
    expect(await statusChanges(t.db, new Date("2026-10-18T00:00:00Z"))).toHaveLength(0);
    const history = await statusHistory(t.db, 311120);
    expect(history.map((r) => r.level)).toEqual(["WARNING", "WATCH"]);
    expect(await statusHistory(t.db, 1)).toEqual([]);
  });

  it("counts a change only when the level or colour differs from the row before (item 3)", async () => {
    const [kilauea] = parseHans(hansMonitored, hansElevated, t0).filter((s) => s.key === "332010");
    if (kilauea === undefined) throw new Error("fixture lacks Kilauea");
    const at = (iso: string) => new Date(iso);
    const reissue = (n: number) => ({
      ...kilauea,
      level: "ADVISORY",
      color: "YELLOW",
      synopsis: `HVO notice ${String(n)}`,
      noticeAt: at(`2026-12-1${String(n)}T18:00:00Z`),
      observedAt: at(`2026-12-1${String(n)}T18:05:00Z`),
    });
    // A volcano's first row is a baseline, not a change.
    await recordStatuses(t.db, [reissue(1)]);
    expect(await statusChanges(t.db, at("2026-12-01T00:00:00Z"))).toEqual([]);
    // New notices at the same level are kept, and the newest synopsis is current, but none is a change.
    for (const n of [2, 3, 4]) await recordStatuses(t.db, [reissue(n)]);
    expect(await statusHistory(t.db, 332010)).toHaveLength(4);
    const latest = (await latestStatuses(t.db)).find((r) => r.key === "332010");
    expect(latest?.synopsis).toBe("HVO notice 4");
    expect(await statusChanges(t.db, at("2026-12-01T00:00:00Z"))).toEqual([]);
    // A move to WATCH/ORANGE counts once; a notice reissued at WATCH after it does not.
    await recordStatuses(t.db, [{ ...reissue(5), level: "WATCH", color: "ORANGE" }]);
    await recordStatuses(t.db, [{ ...reissue(6), level: "WATCH", color: "ORANGE" }]);
    const changes = await statusChanges(t.db, at("2026-12-01T00:00:00Z"));
    expect(changes.map((r) => [r.level, r.color, r.synopsis])).toEqual([
      ["WATCH", "ORANGE", "HVO notice 5"],
    ]);
    // A colour change alone is a change too.
    await recordStatuses(t.db, [{ ...reissue(7), level: "WATCH", color: "RED" }]);
    expect(await statusChanges(t.db, at("2026-12-17T00:00:00Z"))).toHaveLength(1);
  });
  it("dates every row's level from the start of its unbroken run at that level and colour", async () => {
    const [kilauea] = parseHans(hansMonitored, hansElevated, t0).filter((s) => s.key === "332010");
    if (kilauea === undefined) throw new Error("fixture lacks Kilauea");
    const at = (iso: string) => new Date(iso);
    const row = (day: string, level: string, color: string) => ({
      ...kilauea,
      level,
      color,
      synopsis: `notice ${day}`,
      noticeAt: at(`2026-12-${day}T18:00:00Z`),
      observedAt: at(`2026-12-${day}T18:05:00Z`),
    });
    // WATCH, then ADVISORY with two reissues, then WATCH again with one reissue.
    for (const r of [
      row("01", "WATCH", "ORANGE"),
      row("02", "WATCH", "ORANGE"),
      row("08", "ADVISORY", "YELLOW"),
      row("09", "ADVISORY", "YELLOW"),
      row("10", "ADVISORY", "YELLOW"),
      row("14", "WATCH", "ORANGE"),
      row("21", "WATCH", "ORANGE"),
    ])
      await recordStatuses(t.db, [r]);
    // The current status dates its level from the latest return to WATCH, not the first WATCH or the reissue.
    const latest = (await latestStatuses(t.db)).find((r) => r.key === "332010");
    expect(latest?.synopsis).toBe("notice 21");
    expect(latest?.levelSince).toEqual(at("2026-12-14T18:05:00Z"));
    // The history carries it on every row; a row that began its level has it equal to its own time.
    const history = await statusHistory(t.db, 332010);
    expect(history.map((r) => [r.synopsis, r.levelSince.toISOString().slice(8, 10)])).toEqual([
      ["notice 21", "14"],
      ["notice 14", "14"],
      ["notice 10", "08"],
      ["notice 09", "08"],
      ["notice 08", "08"],
      ["notice 02", "01"],
      ["notice 01", "01"],
    ]);
    // A change is the start of its own run.
    const changes = await statusChanges(t.db, at("2026-12-01T00:00:00Z"));
    expect(changes.every((r) => r.levelSince.getTime() === r.observedAt.getTime())).toBe(true);
  });
  it("keeps an observatory's range-wide bulletin out of status changes (item 5)", async () => {
    const [avo] = parseHans(hansMonitored, hansElevated, t0).filter((s) => s.number === null);
    if (avo === undefined) throw new Error("fixture lacks the AVO bulletin");
    expect(avo).toMatchObject({ source: "usgs", key: "avo", name: "Alaskan Volcanoes" });
    await recordStatuses(t.db, [avo]);
    await recordStatuses(t.db, [{ ...avo, level: "ADVISORY", color: "YELLOW", observedAt: t2 }]);
    expect(await statusChanges(t.db, t0)).toEqual([]);
    const latest = (await latestStatuses(t.db)).find((r) => r.key === "avo");
    expect(latest && toApiVolcanoStatus(latest).kind).toBe("bulletin");
    const [kilauea] = parseHans(hansMonitored, hansElevated, t0).filter((s) => s.key === "332010");
    if (kilauea === undefined) throw new Error("fixture lacks Kilauea");
    await recordStatuses(t.db, [kilauea]);
    const k = (await latestStatuses(t.db)).find((r) => r.key === "332010");
    expect(k && toApiVolcanoStatus(k).kind).toBe("volcano");
  });
  it("upserts weekly report entries by volcano and week and lists the latest weeks", async () => {
    expect(await listReports(t.db, 4)).toEqual([]);
    const entries = parseWeeklyReport(weeklyRss, t0);
    expect(await upsertReports(t.db, entries)).toEqual({ inserted: 3, updated: 0 });
    const renamed = entries.map((e) => ({ ...e, title: `${e.title} (revised)`, fetchedAt: t1 }));
    expect(await upsertReports(t.db, renamed)).toEqual({ inserted: 0, updated: 3 });
    expect(await upsertReports(t.db, [])).toEqual({ inserted: 0, updated: 0 });
    const latestWeek = await listReports(t.db, 1);
    expect(latestWeek.map((r) => [r.number, r.category])).toEqual([
      [211060, "new"],
      [311120, "ongoing"],
    ]);
    expect(latestWeek[0]?.title).toContain("(revised)");
    expect(await listReports(t.db, 5)).toHaveLength(3);
    expect((await reportsFor(t.db, 241100)).map((r) => r.week.toISOString())).toEqual([
      "2026-10-07T00:00:00.000Z",
    ]);
  });

  it("runs the status job, tolerating one failed source and failing when both fail", async () => {
    const log = recordingLogger();
    let clock = t0;
    const ctx = { db: t.db, volcano: stubVolcano(), log, now: () => clock };
    const ok = await syncVolcanoStatus(ctx);
    expect(ok).toMatchObject({ fetched: { usgs: 8, geonet: 12 }, inserted: 20 });
    expect(await getRun(t.db, ok.runId)).toMatchObject({
      kind: "volcano_status",
      ok: true,
      eventsInserted: 20,
      error: null,
    });
    // elevated US volcanoes carry the summary line of their current notice, one fetch per notice
    const latest = await latestStatuses(t.db);
    expect(latest.find((r) => r.key === "311120")?.synopsis).toBe(
      "Slow eruption of lava within the summit crater continues.",
    );
    expect(latest.find((r) => r.key === "311360")?.synopsis).toBe("Low-level unrest continues.");
    expect(latest.find((r) => r.key === "avo")?.synopsis).toBeNull();
    expect(ctx.volcano.calls.filter((c) => c.startsWith("notice:"))).toHaveLength(3);
    clock = t1;
    // a notice that fails to load only warns; a row without a notice has nothing to read
    const partial = await syncVolcanoStatus({
      ...ctx,
      volcano: stubVolcano({
        geonet: new Error("geonet down"),
        monitored: [...hansMonitored, { volcano_name: "Nowhere" }],
        notices: { "DOI-USGS-HVO-2026-10-16T18:37:16+00:00": new Error("notice down") },
      }),
    });
    expect(partial).toMatchObject({ fetched: { usgs: 9 }, inserted: 1 });
    expect(await getRun(t.db, partial.runId)).toMatchObject({
      ok: true,
      error: "geonet: geonet down",
    });
    expect(log.entries.some((e) => e.level === "warn")).toBe(true);
    const broken = stubVolcano({
      monitored: new Error("hans down"),
      geonet: new Error("geonet down"),
    });
    await expect(syncVolcanoStatus({ ...ctx, volcano: broken })).rejects.toThrow(
      "usgs: hans down; geonet: geonet down",
    );
    const failed = await getRun(t.db, partial.runId + 1);
    expect(failed).toMatchObject({ ok: false, error: "usgs: hans down; geonet: geonet down" });
  });

  it("runs the report job and records a blocked feed as a failed run", async () => {
    const log = recordingLogger();
    const ctx = { db: t.db, volcano: stubVolcano(), log, now: () => t0 };
    const ok = await syncVolcanoReports(ctx);
    expect(ok).toMatchObject({ entries: 3, inserted: 3, updated: 0 });
    expect(await getRun(t.db, ok.runId)).toMatchObject({
      kind: "volcano_reports",
      ok: true,
      eventsInserted: 3,
    });
    const blocked = stubVolcano({
      weekly: new VolcanoHttpError(403, "https://volcano.si.edu/news/WeeklyVolcanoRSS.xml"),
    });
    await expect(syncVolcanoReports({ ...ctx, volcano: blocked })).rejects.toThrow("403");
    expect(await getRun(t.db, ok.runId + 1)).toMatchObject({
      ok: false,
      error: "https://volcano.si.edu/news/WeeklyVolcanoRSS.xml answered 403",
    });
  });
});

if (!docker) {
  it("skipped: Docker is not reachable", () => {
    expect(true).toBe(true);
  });
}
