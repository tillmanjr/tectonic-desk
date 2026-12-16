import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { IngestContext } from "../../src/ingest/context.js";
import { rereadCatalog } from "../../src/ingest/reread.js";
import { recordWindow, type WindowKey } from "../../src/repositories/catalog-windows.js";
import { getEvent, upsertEvents } from "../../src/repositories/events.js";
import { getRun, startRun } from "../../src/repositories/ingest-runs.js";
import { listRevisions } from "../../src/repositories/revisions.js";
import { UsgsHttpError, type QueryParams } from "../../src/usgs/client.js";
import { detailDocumentSchema } from "../../src/usgs/schema.js";
import { makeEvent } from "../fixtures.js";
import { dockerAvailable, startPostgres, type TestDb } from "../setup/postgres.js";
import { loadFixture, recordingLogger } from "../support/fixtures.js";
import { stubUsgs, type StubOptions } from "../support/usgs-stub.js";

const docker = await dockerAvailable();
const detailUs = loadFixture("detail_us.json", detailDocumentSchema);
const NOW = new Date("2027-01-05T12:00:00Z");
const HOUR = 3_600_000;
const BOX = "-136,27,-104,53";
const iso = (d: Date): string => d.toISOString();

describe.skipIf(!docker)("scheduled re-read", () => {
  let t: TestDb;
  const ctx = (opts: StubOptions = {}, now: Date = NOW) => {
    const usgs = stubUsgs(opts);
    const c: IngestContext = { db: t.db, usgs, log: recordingLogger(), now: () => now };
    return { ...c, usgs };
  };
  const sleeps = () => {
    const calls: number[] = [];
    const sleep = (ms: number): Promise<void> => {
      calls.push(ms);
      return Promise.resolve();
    };
    return { calls, sleep };
  };
  const featureAt = (id: string, time: string, mag = 3, types = "", updated = time) => ({
    id,
    properties: { time: Date.parse(time), updated: Date.parse(updated), mag, types },
    geometry: { coordinates: [-120, 36, 10] },
  });
  const inWindow = (all: ReturnType<typeof featureAt>[]) => (p: QueryParams) => ({
    features: all.filter(
      (f) => f.properties.time >= p.starttime.getTime() && f.properties.time < p.endtime.getTime(),
    ),
  });
  let seedRun = 0;
  const frozen = async (
    from: string,
    to: string,
    completedAt: string,
    scope: Pick<WindowKey, "minMag" | "bbox"> = { minMag: 2.5, bbox: null },
  ) => {
    await recordWindow(t.db, {
      from: new Date(from),
      to: new Date(to),
      ...scope,
      events: 9,
      pages: 1,
      runId: seedRun,
      completedAt: new Date(completedAt),
    });
  };
  const windowRow = async (from: string, minMag: number | null = 2.5) =>
    (await t.db.query.catalogWindows.findMany()).find(
      (w) => w.fromTime.getTime() === Date.parse(from) && w.minMag === minMag,
    );
  const starts = (calls: QueryParams[]) => calls.map((q) => iso(q.starttime));

  beforeAll(async () => {
    t = await startPostgres();
  });
  afterAll(async () => {
    await t.stop();
  });
  beforeEach(async () => {
    await t.truncate();
    seedRun = await startRun(t.db, "backfill", {}, new Date("2026-10-01T00:00:00Z"));
  });

  it("S1 S2 S4 S7 S8 S9: re-reads the stalest due frozen windows of every range up to the cap", async () => {
    await frozen("1965-01-01", "1966-01-01", "2026-11-01T00:00:00Z"); // deep, 65 days: due
    await frozen("1966-01-01", "1967-01-01", "2026-12-20T00:00:00Z"); // deep, 16 days: not due
    await frozen("2025-06-01", "2025-07-01", "2026-12-25T00:00:00Z"); // recent, 11 days: due
    await frozen("2025-07-01", "2025-08-01", "2027-01-02T00:00:00Z"); // recent, 3 days: not due
    await frozen("1980-03-01", "1980-04-01", "2026-10-01T00:00:00Z", { minMag: null, bbox: BOX });
    await upsertEvents(t.db, [
      makeEvent({
        id: "old65",
        time: new Date("1965-05-01T00:00:00Z"),
        updated: new Date("2020-01-01T00:00:00Z"),
        mag: 6.1,
      }),
    ]);
    const revised = featureAt("old65", "1965-05-01T00:00:00Z", 6.4, "", "2026-12-01T00:00:00Z");
    const s = sleeps();
    const c = ctx({ query: inWindow([revised]) });

    const r = await rereadCatalog(c, { maxWindows: 2, pauseMs: 5, sleep: s.sleep });

    expect(starts(c.usgs.calls.query)).toEqual([
      "1980-03-01T00:00:00.000Z",
      "1965-01-01T00:00:00.000Z",
    ]);
    expect(c.usgs.calls.query[0]?.minmagnitude).toBeUndefined();
    expect(c.usgs.calls.query[0]?.bbox).toEqual({
      minLon: -136,
      minLat: 27,
      maxLon: -104,
      maxLat: 53,
    });
    expect(c.usgs.calls.query[1]).toMatchObject({ minmagnitude: 2.5 });
    expect(s.calls).toEqual([5, 5]);
    expect((await getEvent(t.db, "old65"))?.mag).toBe(6.4);
    // Revision history R6: the scheduled re-read labels its revisions.
    expect((await listRevisions(t.db, "old65")).map((r) => [r.source, r.mag])).toEqual([
      ["reread", 6.1],
    ]);
    expect(await windowRow("1965-01-01")).toMatchObject({
      runId: r.runId,
      completedAt: NOW,
      events: 1,
    });
    expect((await windowRow("2025-06-01"))?.completedAt).toEqual(new Date("2026-12-25T00:00:00Z"));
    expect(r.events).toEqual({ inserted: 0, updated: 1, skipped: 0, merged: 0 });
    const run = r.runId === null ? null : await getRun(t.db, r.runId);
    expect(run).toMatchObject({ kind: "backfill", ok: true, eventsUpdated: 1, eventsMerged: 0 });
    expect(run?.detail).toMatchObject({
      scheduled: true,
      windows: [
        { tier: "deep", from: "1980-03-01T00:00:00.000Z", minMag: null, bbox: BOX },
        { tier: "deep", from: "1965-01-01T00:00:00.000Z", minMag: 2.5, bbox: null },
      ],
      unsettled: [],
    });

    // The next pass picks up the recent window the cap left waiting, and nothing else.
    const next = ctx({ query: inWindow([]) });
    await rereadCatalog(next, { maxWindows: 2, sleep: s.sleep });
    expect(starts(next.usgs.calls.query)).toEqual(["2025-06-01T00:00:00.000Z"]);
  });

  it("S3 S5 S11 S12: re-reads a live range's unsettled windows daily, freezing those that settled", async () => {
    await frozen("2026-10-01", "2026-11-01", "2027-01-01T00:00:00Z"); // recent, not due
    await upsertEvents(t.db, [
      makeEvent({
        id: "dec1",
        time: new Date("2026-12-10T00:00:00Z"),
        updated: new Date("2026-12-10T01:00:00Z"),
        mag: 4.9,
        types: ["origin"],
      }),
    ]);
    const all = [
      featureAt("nov1", "2026-11-20T00:00:00Z"),
      featureAt("dec1", "2026-12-10T00:00:00Z", 5.1, ",moment-tensor,", "2026-12-20T00:00:00Z"),
    ];
    const details = { dec1: { ...detailUs, id: "dec1" } };
    const c = ctx({ query: inWindow(all), details });

    const r = await rereadCatalog(c, { sleep: sleeps().sleep, detailLimit: 5 });

    expect(starts(c.usgs.calls.query)).toEqual([
      "2027-01-01T00:00:00.000Z",
      "2026-12-01T00:00:00.000Z",
      "2026-11-01T00:00:00.000Z",
    ]);
    expect((await getEvent(t.db, "dec1"))?.types).toContain("moment-tensor");
    expect(await windowRow("2026-11-01")).toMatchObject({ runId: r.runId, events: 1 });
    expect(await windowRow("2026-12-01")).toBeUndefined();
    expect(c.usgs.calls.detail).toEqual(["dec1"]);
    expect(r.details).toMatchObject({ fetched: 1 });
    const run = r.runId === null ? null : await getRun(t.db, r.runId);
    expect(run?.detail).toMatchObject({
      unsettled: [{ minMag: 2.5, bbox: null }],
      windows: [
        { tier: "unsettled", from: "2027-01-01T00:00:00.000Z" },
        { tier: "unsettled", from: "2026-12-01T00:00:00.000Z" },
        { tier: "unsettled", from: "2026-11-01T00:00:00.000Z" },
      ],
    });

    // Same day, after a restart: nothing is due, and no run is recorded.
    const again = ctx({ query: inWindow(all) }, new Date(NOW.getTime() + HOUR));
    expect(await rereadCatalog(again, { sleep: sleeps().sleep })).toMatchObject({
      runId: null,
      windows: [],
    });
    expect(again.usgs.calls.query).toEqual([]);

    // A day later the unsettled tier is due again, from the newly frozen November on.
    const tomorrow = ctx({ query: inWindow(all) }, new Date(NOW.getTime() + 25 * HOUR));
    await rereadCatalog(tomorrow, { sleep: sleeps().sleep, detailLimit: 0 });
    expect(starts(tomorrow.usgs.calls.query)).toEqual([
      "2027-01-01T00:00:00.000Z",
      "2026-12-01T00:00:00.000Z",
    ]);
  });

  it("S10: counts stored events of the range that a re-read no longer returns, and keeps them", async () => {
    await frozen("1965-01-01", "1966-01-01", "2026-11-01T00:00:00Z");
    await upsertEvents(t.db, [
      makeEvent({ id: "a65", time: new Date("1965-02-01T00:00:00Z"), mag: 5 }),
      makeEvent({ id: "b65", time: new Date("1965-03-01T00:00:00Z"), mag: 5 }),
      makeEvent({ id: "small65", time: new Date("1965-04-01T00:00:00Z"), mag: 2 }),
      makeEvent({ id: "nomag65", time: new Date("1965-04-02T00:00:00Z"), mag: null }),
    ]);
    const c = ctx({ query: inWindow([featureAt("a65", "1965-02-01T00:00:00Z", 5)]) });

    const r = await rereadCatalog(c, { sleep: sleeps().sleep, detailLimit: 0 });

    expect(r.missing).toBe(1);
    expect(await getEvent(t.db, "b65")).not.toBeNull();
    const run = r.runId === null ? null : await getRun(t.db, r.runId);
    expect(run?.detail).toMatchObject({
      missing: [{ from: "1965-01-01T00:00:00.000Z", count: 1, sample: ["b65"] }],
    });
  });

  it("S10: limits a bbox range's count to events inside its box", async () => {
    await frozen("1980-03-01", "1980-04-01", "2026-10-01T00:00:00Z", { minMag: null, bbox: BOX });
    await upsertEvents(t.db, [
      makeEvent({
        id: "inside",
        time: new Date("1980-03-02T00:00:00Z"),
        latitude: 36,
        longitude: -120,
      }),
      makeEvent({
        id: "outside",
        time: new Date("1980-03-03T00:00:00Z"),
        latitude: 36,
        longitude: 140,
      }),
    ]);
    const c = ctx({ query: inWindow([]) });
    const r = await rereadCatalog(c, { pauseMs: 0, detailLimit: 0 });
    expect(r.missing).toBe(1);
  });

  it("S6: a failing window fails the run and keeps its old stamp; windows already done keep theirs", async () => {
    await frozen("1965-01-01", "1966-01-01", "2026-10-01T00:00:00Z");
    await frozen("1964-01-01", "1965-01-01", "2026-11-01T00:00:00Z");
    const c = ctx({
      query: (p) => {
        if (p.starttime.getUTCFullYear() === 1964) throw new UsgsHttpError(400, "q");
        return { features: [] };
      },
    });
    await expect(rereadCatalog(c, { sleep: sleeps().sleep })).rejects.toThrow("400");
    expect((await windowRow("1965-01-01"))?.completedAt).toEqual(NOW);
    expect((await windowRow("1964-01-01"))?.completedAt).toEqual(new Date("2026-11-01T00:00:00Z"));
    const runs = (await t.db.query.ingestRuns.findMany()).filter((x) => x.id !== seedRun);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ kind: "backfill", ok: false });
    expect(runs[0]?.detail).toMatchObject({ scheduled: true });
  });

  it("does nothing on an empty catalog", async () => {
    const c = ctx();
    expect(await rereadCatalog(c)).toMatchObject({ runId: null, windows: [], missing: 0 });
    expect(c.usgs.calls.query).toEqual([]);
  });
});

if (!docker) {
  it("skipped: Docker is not reachable, start Docker Desktop to run integration tests", () => {
    expect(true).toBe(true);
  });
}
