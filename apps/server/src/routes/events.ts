import type {
  ApiDepthType,
  ApiEventCount,
  ApiEventGrid,
  ApiEventList,
  ApiEventSummary,
  ApiShakeMap,
} from "@tectonic/shared";
import type { FastifyPluginCallback } from "fastify";
import { cacheFor } from "../api/cache.js";
import { createLimiter } from "../api/limit.js";
import { HttpError, notFound } from "../api/errors.js";
import {
  eventIdSchema,
  parseEventsFilter,
  parseEventsQuery,
  parseGridQuery,
  parseOrThrow,
  parseSummaryQuery,
  toListFilter,
} from "../api/schemas.js";
import { isoOrNull, toApiEvent, toApiEventDetail, toApiFilter } from "../api/serialize.js";
import {
  countEvents,
  getEvent,
  gridEvents,
  listEventsWithPreferred,
  storeDepthType,
  summarizeEvents,
} from "../repositories/events.js";
import { listRevisions } from "../repositories/revisions.js";
import { UsgsHttpError } from "../usgs/client.js";
import { originDepth } from "../usgs/parse.js";

export const eventRoutes: FastifyPluginCallback = (app, _opts, done) => {
  app.get("/api/events", async (request, reply): Promise<ApiEventList> => {
    const q = parseEventsQuery(request.query, app.now());
    const rows = await listEventsWithPreferred(app.db, toListFilter(q));
    cacheFor(reply, 60);
    return {
      events: rows.map((e) => toApiEvent(e, e.mechanisms)),
      count: rows.length,
      truncated: rows.length >= q.limit,
      query: { ...toApiFilter(q), limit: q.limit },
    };
  });

  app.get("/api/events/count", async (request, reply): Promise<ApiEventCount> => {
    const q = parseEventsFilter(request.query, app.now());
    const total = await countEvents(app.db, toListFilter(q));
    cacheFor(reply, 60);
    return { count: total, query: toApiFilter(q) };
  });

  app.get("/api/events/summary", async (request, reply): Promise<ApiEventSummary> => {
    const q = parseSummaryQuery(request.query, app.now());
    const bins = await summarizeEvents(app.db, toListFilter(q), q.by);
    cacheFor(reply, 300);
    return {
      by: q.by,
      bins: bins.map((b) => ({ ...b, start: b.start.toISOString() })),
      query: toApiFilter(q),
    };
  });

  app.get("/api/events/grid", async (request, reply): Promise<ApiEventGrid> => {
    const q = parseGridQuery(request.query, app.now());
    const cells = await gridEvents(app.db, toListFilter(q), q.cell);
    cacheFor(reply, 300);
    return { cell: q.cell, cells, query: toApiFilter(q) };
  });

  app.get("/api/events/:id", async (request, reply) => {
    const { id } = parseOrThrow(eventIdSchema, request.params);
    const event = await getEvent(app.db, id);
    if (!event) throw notFound("event not found");
    cacheFor(reply, 60);
    return toApiEventDetail(event, await listRevisions(app.db, id));
  });

  // The origin's depth type (D-021): answered from the store when known, else read from the
  // detail document and stored. Only stored events are looked up, one ComCat read per event
  // at a time and at most two at once, so the route cannot be used to drive requests at USGS.
  const lookups = new Map<string, Promise<ApiDepthType>>();
  const limit = createLimiter(2);
  async function lookUp(id: string, storedDepth: number | null): Promise<ApiDepthType> {
    let detail;
    try {
      detail = await app.usgs.fetchDetail(id);
    } catch (err: unknown) {
      // ComCat answers 404 for an unknown id, 409 for a deleted event and 400 for a bad one.
      if (err instanceof UsgsHttpError && [400, 404, 409].includes(err.status)) {
        throw notFound("event not found in ComCat");
      }
      app.log.warn({ id, err }, "depth type unavailable");
      throw new HttpError(502, "depth type unavailable");
    }
    const origin = originDepth(detail);
    await storeDepthType(app.db, [id], origin.depthType, origin.depthKm);
    return { depthType: origin.depthKm === storedDepth ? origin.depthType : null };
  }

  app.get("/api/events/:id/depth-type", async (request, reply): Promise<ApiDepthType> => {
    const { id } = parseOrThrow(eventIdSchema, request.params);
    const stored = await getEvent(app.db, id);
    if (stored === null) throw notFound("event not found");
    let answer: ApiDepthType = { depthType: stored.depthType };
    if (stored.depthType === null) {
      let running = lookups.get(id);
      if (running === undefined) {
        running = limit(() => lookUp(id, stored.depthKm)).finally(() => lookups.delete(id));
        lookups.set(id, running);
      }
      answer = await running;
    }
    cacheFor(reply, 600);
    return answer;
  });

  // Read from USGS on demand through the cache; no database row is needed, so an event the
  // catalogue has not ingested yet still has its ShakeMap.
  app.get("/api/events/:id/shakemap", async (request, reply): Promise<ApiShakeMap> => {
    const { id } = parseOrThrow(eventIdSchema, request.params);
    let map;
    try {
      map = await app.shakemaps.get(id);
    } catch (err: unknown) {
      request.log.warn({ id, err }, "shakemap unavailable");
      throw new HttpError(502, "shakemap unavailable");
    }
    if (map === null) throw notFound("no ShakeMap for this event");
    cacheFor(reply, 600);
    return { ...map, processed: isoOrNull(map.processed) };
  });

  done();
};
