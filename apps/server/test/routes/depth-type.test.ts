import type { ApiDepthType } from "@tectonic/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { getEvent, storeDepthType, upsertEvents } from "../../src/repositories/events.js";
import { UsgsHttpError, type UsgsClient } from "../../src/usgs/client.js";
import { detailDocumentSchema, type DetailDocument } from "../../src/usgs/schema.js";
import { makeEvent } from "../fixtures.js";
import { dockerAvailable, startPostgres, type TestDb } from "../setup/postgres.js";
import { loadFixture } from "../support/fixtures.js";
import { stubUsgs } from "../support/usgs-stub.js";

const docker = await dockerAvailable();
const detailUs = loadFixture("detail_us.json", detailDocumentSchema);
const ID = "us6000u1z5";
const url = (id: string) => `/api/events/${id}/depth-type`;

// Fixed depths design, F4, F5, F8, and the review of 2026-12-15.
describe.skipIf(!docker)("GET /api/events/:id/depth-type", () => {
  let t: TestDb;
  beforeAll(async () => {
    t = await startPostgres();
  });
  afterAll(async () => {
    await t.stop();
  });
  beforeEach(async () => {
    await t.truncate();
    await upsertEvents(t.db, [makeEvent({ id: ID, depthKm: 10 })]);
  });

  it("looks the type up in ComCat, stores it, and answers it", async () => {
    const usgs = stubUsgs({ details: { [ID]: detailUs } });
    const app = buildApp({ db: t.db, usgs });
    const res = await app.inject({ method: "GET", url: url(ID) });
    expect(res.statusCode).toBe(200);
    expect(res.json<ApiDepthType>()).toEqual({ depthType: "operator assigned" });
    expect(res.headers["cache-control"]).toContain("max-age=600");
    expect((await getEvent(t.db, ID))?.depthType).toBe("operator assigned");
    await app.close();
  });

  it("answers a stored type, none included, without asking ComCat", async () => {
    const usgs = stubUsgs();
    const app = buildApp({ db: t.db, usgs });
    await storeDepthType(t.db, [ID], "none", 10);
    expect((await app.inject({ method: "GET", url: url(ID) })).json<ApiDepthType>()).toEqual({
      depthType: "none",
    });
    expect(usgs.calls.detail).toEqual([]);
    await app.close();
  });

  it("stores and answers none when ComCat gives no depth type", async () => {
    const bare = { ...detailUs, properties: { ...detailUs.properties, products: {} } };
    const app = buildApp({ db: t.db, usgs: stubUsgs({ details: { [ID]: bare } }) });
    const res = await app.inject({ method: "GET", url: url(ID) });
    expect(res.json<ApiDepthType>()).toEqual({ depthType: "none" });
    expect((await getEvent(t.db, ID))?.depthType).toBe("none");
    await app.close();
  });

  it("answers null and stores nothing when ComCat's detail describes another depth", async () => {
    const moved: DetailDocument = { ...detailUs, geometry: { coordinates: [0, 0, 33] } };
    const app = buildApp({ db: t.db, usgs: stubUsgs({ details: { [ID]: moved } }) });
    const res = await app.inject({ method: "GET", url: url(ID) });
    expect(res.json<ApiDepthType>()).toEqual({ depthType: null });
    expect((await getEvent(t.db, ID))?.depthType).toBeNull();
    await app.close();
  });

  it("answers 404 for an event the store lacks, without asking ComCat", async () => {
    const usgs = stubUsgs({ details: { other: detailUs } });
    const app = buildApp({ db: t.db, usgs });
    expect((await app.inject({ method: "GET", url: url("other") })).statusCode).toBe(404);
    expect(usgs.calls.detail).toEqual([]);
    await app.close();
  });

  it("answers 404 when ComCat does not know the event (404, 409, 400) and 502 when it fails", async () => {
    await upsertEvents(t.db, [
      makeEvent({ id: "gone", depthKm: 10 }),
      makeEvent({ id: "deleted", depthKm: 10 }),
      makeEvent({ id: "bad", depthKm: 10 }),
    ]);
    const usgs = stubUsgs({
      details: {
        gone: new UsgsHttpError(404, "u"),
        deleted: new UsgsHttpError(409, "u"),
        bad: new UsgsHttpError(400, "u"),
        [ID]: new Error("down"),
      },
    });
    const app = buildApp({ db: t.db, usgs });
    for (const id of ["gone", "deleted", "bad"]) {
      expect((await app.inject({ method: "GET", url: url(id) })).statusCode).toBe(404);
    }
    const down = await app.inject({ method: "GET", url: url(ID) });
    expect(down.statusCode).toBe(502);
    await app.close();
  });

  it("asks ComCat once for concurrent requests on one event, and at most two at a time", async () => {
    await upsertEvents(t.db, [
      makeEvent({ id: "e1", depthKm: 10 }),
      makeEvent({ id: "e2", depthKm: 10 }),
      makeEvent({ id: "e3", depthKm: 10 }),
    ]);
    const calls: string[] = [];
    let active = 0;
    let peak = 0;
    const waiting: (() => void)[] = [];
    const usgs: UsgsClient = {
      ...stubUsgs(),
      fetchDetail: (id) => {
        calls.push(id);
        active += 1;
        peak = Math.max(peak, active);
        return new Promise((resolve) => {
          waiting.push(() => {
            active -= 1;
            resolve({ ...detailUs, id });
          });
        });
      },
    };
    const app = buildApp({ db: t.db, usgs });
    const settled = { done: false };
    const answers = Promise.all(
      [ID, ID, "e1", "e2", "e3"].map((id) => app.inject({ method: "GET", url: url(id) })),
    ).finally(() => {
      settled.done = true;
    });
    // Hold ComCat until every request is in flight, then answer one at a time.
    await new Promise((r) => setTimeout(r, 200));
    expect(calls).toHaveLength(2);
    for (let i = 0; i < 500 && !settled.done; i++) {
      await new Promise((r) => setTimeout(r, 10));
      waiting.shift()?.();
    }
    const res = await answers;
    expect(res.map((r) => r.statusCode)).toEqual([200, 200, 200, 200, 200]);
    expect(calls.filter((c) => c === ID)).toHaveLength(1);
    expect(calls).toHaveLength(4);
    expect(peak).toBe(2);
    await app.close();
  });
});

if (!docker) {
  it("skipped: Docker is not reachable, start Docker Desktop to run integration tests", () => {
    expect(true).toBe(true);
  });
}
