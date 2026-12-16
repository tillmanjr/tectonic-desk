// Revision history (docs/superpowers/specs/2026-12-15-revision-history-design.md), R1-R3, R6, R7, T1, T2, T5-T7.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eventRevisions } from "../../src/db/schema.js";
import { getEvent, storeDepthType, upsertEvents } from "../../src/repositories/events.js";
import { listRevisions } from "../../src/repositories/revisions.js";
import { makeEvent } from "../fixtures.js";
import { dockerAvailable, startPostgres, type TestDb } from "../setup/postgres.js";

const docker = await dockerAvailable();
const T = new Date("2026-12-01T00:00:00Z");
const later = (minutes: number) => new Date(T.getTime() + minutes * 60_000);

describe.skipIf(!docker)("revision history", () => {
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

  it("R1: keeps the values a newer revision replaced, with both stamps and the source", async () => {
    const e = makeEvent({ id: "us1", mag: 4.9, magType: "mb", status: "automatic", updated: T });
    await upsertEvents(t.db, [e]);
    expect(await listRevisions(t.db, "us1")).toEqual([]);

    await upsertEvents(t.db, [{ ...e, mag: 5.1, magType: "mww", updated: later(10) }]);
    expect((await getEvent(t.db, "us1"))?.mag).toBe(5.1);
    const [r] = await listRevisions(t.db, "us1");
    expect(r).toMatchObject({
      eventId: "us1",
      lineage: "us1",
      source: "feed",
      mergedFrom: null,
      supersededUpdated: T,
      byUpdated: later(10),
      mag: 4.9,
      magType: "mb",
      status: "automatic",
      depthKm: e.depthKm,
      latitude: e.latitude,
      longitude: e.longitude,
      time: e.time,
    });
    expect(r?.seenAt).toBeInstanceOf(Date);

    // A second revision is listed after the first.
    await upsertEvents(
      t.db,
      [{ ...e, mag: 5.1, magType: "mww", depthKm: 12.4, status: "reviewed", updated: later(20) }],
      "reread",
    );
    expect((await listRevisions(t.db, "us1")).map((x) => [x.source, x.mag, x.status])).toEqual([
      ["feed", 4.9, "automatic"],
      ["reread", 5.1, "automatic"],
    ]);
  });

  it("R2 R3: no revision for untracked changes, an unchanged stamp or a new event", async () => {
    const e = makeEvent({ id: "us2", updated: T, felt: 3, sig: 400, place: "here" });
    await upsertEvents(t.db, [e]);
    await upsertEvents(t.db, [{ ...e, felt: 90, sig: 650, place: "there", updated: later(5) }]);
    await upsertEvents(t.db, [{ ...e, mag: 9, updated: later(5) }]);
    expect(await listRevisions(t.db, "us2")).toEqual([]);
    expect((await getEvent(t.db, "us2"))?.place).toBe("there");
  });

  it("R6: labels each source, and tracks epicentre, origin time and a cleared magnitude", async () => {
    const e = makeEvent({ id: "us3", updated: T });
    await upsertEvents(t.db, [e]);
    await upsertEvents(t.db, [{ ...e, latitude: 1, updated: later(1) }], "detail");
    await upsertEvents(t.db, [{ ...e, latitude: 1, longitude: 2, updated: later(2) }], "backfill");
    await upsertEvents(t.db, [
      { ...e, latitude: 1, longitude: 2, time: later(-1), updated: later(3) },
    ]);
    await upsertEvents(
      t.db,
      [{ ...e, latitude: 1, longitude: 2, time: later(-1), mag: null, updated: later(4) }],
      "reread",
    );
    expect((await listRevisions(t.db, "us3")).map((x) => x.source)).toEqual([
      "detail",
      "backfill",
      "feed",
      "reread",
    ]);
  });

  it("R7: moves a merged event's revisions to the survivor and lists the merge", async () => {
    const a = makeEvent({ id: "ci100", mag: 3.1, magType: "ml", updated: T });
    await upsertEvents(t.db, [a]);
    await upsertEvents(t.db, [{ ...a, mag: 3.3, updated: later(1) }]);
    const b = makeEvent({
      id: "us900",
      mag: 3.4,
      magType: "mww",
      updated: later(2),
      raw: { ids: ",ci100,us900," },
    });
    expect(await upsertEvents(t.db, [b])).toMatchObject({ inserted: 1, merged: 1 });
    expect(await listRevisions(t.db, "ci100")).toEqual([]);
    const moved = await listRevisions(t.db, "us900");
    expect(moved.map((x) => [x.mergedFrom, x.mag, x.magType])).toEqual([
      [null, 3.1, "ml"],
      ["ci100", 3.3, "ml"],
    ]);
    expect(moved[1]).toMatchObject({ supersededUpdated: later(1), byUpdated: later(2) });
    expect(moved.map((x) => x.lineage)).toEqual(["ci100", "ci100"]);
  });

  it("R7: keeps each history's lineage when the survivor already had its own", async () => {
    const a = makeEvent({ id: "ci100", mag: 3.1, magType: "ml", updated: T });
    const b = makeEvent({ id: "us900", mag: 3.6, magType: "mb", updated: T });
    await upsertEvents(t.db, [a, b]);
    await upsertEvents(t.db, [
      { ...a, mag: 3.3, updated: later(1) },
      { ...b, mag: 3.5, updated: later(1) },
    ]);
    await upsertEvents(t.db, [
      { ...b, mag: 3.4, magType: "mww", updated: later(2), raw: { ids: ",ci100,us900," } },
    ]);
    const rows = await listRevisions(t.db, "us900");
    expect(rows.map((x) => [x.lineage, x.mergedFrom, x.mag])).toEqual(
      expect.arrayContaining([
        ["ci100", null, 3.1],
        ["us900", null, 3.6],
        ["ci100", "ci100", 3.3],
        ["us900", null, 3.5],
      ]),
    );
    expect(rows).toHaveLength(4);
  });

  // Depth type in the history (snapshot only), T1, T2, T5-T7.
  it("T1: keeps the depth type the event had when an update moves its depth", async () => {
    const e = makeEvent({ id: "us10", depthKm: 33, updated: T });
    await upsertEvents(t.db, [e]);
    await storeDepthType(t.db, ["us10"], "operator assigned", 33);
    await upsertEvents(t.db, [{ ...e, depthKm: 12.4, updated: later(1) }]);
    const [r] = await listRevisions(t.db, "us10");
    expect(r).toMatchObject({ depthKm: 33, depthType: "operator assigned" });
    expect((await getEvent(t.db, "us10"))?.depthType).toBeNull();
  });

  it("T2: a revision of an event without a type keeps null, and the event keeps its type", async () => {
    const e = makeEvent({ id: "us11", mag: 4.0, depthKm: 10, updated: T });
    await upsertEvents(t.db, [e]);
    await upsertEvents(t.db, [{ ...e, mag: 4.2, updated: later(1) }]);
    expect((await listRevisions(t.db, "us11"))[0]?.depthType).toBeNull();

    await storeDepthType(t.db, ["us11"], "from location", 10);
    await upsertEvents(t.db, [{ ...e, mag: 4.3, updated: later(2) }]);
    expect((await listRevisions(t.db, "us11"))[1]?.depthType).toBe("from location");
    expect((await getEvent(t.db, "us11"))?.depthType).toBe("from location");
  });

  it("T5: a change of depth type alone writes no revision", async () => {
    const e = makeEvent({ id: "us12", depthKm: 33, updated: T });
    await upsertEvents(t.db, [e]);
    await storeDepthType(t.db, ["us12"], "from location", 33);
    await storeDepthType(t.db, ["us12"], "operator assigned", 33);
    expect(await listRevisions(t.db, "us12")).toEqual([]);
  });

  it("T6: a merge row keeps the merged-away event's depth type", async () => {
    const a = makeEvent({ id: "ci200", depthKm: 33, updated: T });
    await upsertEvents(t.db, [a]);
    await storeDepthType(t.db, ["ci200"], "operator assigned", 33);
    const b = makeEvent({
      id: "us200",
      depthKm: 12,
      updated: later(1),
      raw: { ids: ",ci200,us200," },
    });
    await upsertEvents(t.db, [b]);
    const [r] = await listRevisions(t.db, "us200");
    expect(r).toMatchObject({ mergedFrom: "ci200", depthKm: 33, depthType: "operator assigned" });
  });

  it("T7: a row kept before depth types were recorded reads null", async () => {
    await t.db.insert(eventRevisions).values({
      eventId: "us13",
      lineage: "us13",
      source: "feed",
      supersededUpdated: T,
      byUpdated: later(1),
      time: T,
      latitude: 0,
      longitude: 0,
      depthKm: 10,
      mag: 4,
      magType: "mb",
      status: "reviewed",
    });
    expect((await listRevisions(t.db, "us13"))[0]?.depthType).toBeNull();
  });
});

if (!docker) {
  it("skipped: Docker is not reachable, start Docker Desktop to run integration tests", () => {
    expect(true).toBe(true);
  });
}
