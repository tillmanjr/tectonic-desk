import type { EventRevision } from "@tectonic/shared";
import { asc, eq } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { eventRevisions, type EventRevisionRow } from "../db/schema.js";

export function rowToRevision(r: EventRevisionRow): EventRevision {
  return {
    eventId: r.eventId,
    lineage: r.lineage,
    source: r.source,
    mergedFrom: r.mergedFrom,
    supersededUpdated: r.supersededUpdated,
    byUpdated: r.byUpdated,
    seenAt: r.seenAt,
    time: r.time,
    latitude: r.latitude,
    longitude: r.longitude,
    depthKm: r.depthKm,
    depthType: r.depthType,
    mag: r.mag,
    magType: r.magType,
    status: r.status,
  };
}

/** An event's revisions, oldest first (D-023). */
export async function listRevisions(db: Db, eventId: string): Promise<EventRevision[]> {
  const rows = await db
    .select()
    .from(eventRevisions)
    .where(eq(eventRevisions.eventId, eventId))
    .orderBy(asc(eventRevisions.byUpdated), asc(eventRevisions.id));
  return rows.map(rowToRevision);
}
