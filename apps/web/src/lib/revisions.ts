import { distanceKm, type ApiRevision, type RevisionSource } from "@tectonic/shared";
import { fmtMag, fmtStamp, type Zone } from "./format.js";

/** The tracked fields, as a revision kept them or as the event stands now (D-023). */
export type RevisionState = Pick<
  ApiRevision,
  "time" | "latitude" | "longitude" | "depthKm" | "mag" | "magType" | "status"
>;

/** A feed revision needs no note; the others say where the change came from. */
const SOURCE_NOTE: Record<RevisionSource, string | null> = {
  feed: null,
  detail: "detail document",
  backfill: "backfill",
  reread: "catalog re-read",
};

const magText = (s: RevisionState): string => `${s.magType ?? "M"} ${fmtMag(s.mag)}`;
const depthText = (km: number | null): string => (km === null ? "—" : km.toFixed(1));

/** What changed from `a` to `b`, one phrase per field. */
export function changesBetween(a: RevisionState, b: RevisionState): string[] {
  const out: string[] = [];
  if (a.mag !== b.mag || a.magType !== b.magType) out.push(`${magText(a)} → ${magText(b)}`);
  if (a.depthKm !== b.depthKm) {
    out.push(`depth ${depthText(a.depthKm)} → ${depthText(b.depthKm)} km`);
  }
  if (a.latitude !== b.latitude || a.longitude !== b.longitude) {
    const km = distanceKm([a.longitude, a.latitude], [b.longitude, b.latitude]);
    out.push(`epicentre moved ${km.toFixed(1)} km`);
  }
  const seconds = (Date.parse(b.time) - Date.parse(a.time)) / 1000;
  if (seconds !== 0) out.push(`origin time ${seconds > 0 ? "+" : ""}${seconds.toFixed(1)} s`);
  if (a.status !== b.status) out.push(`${a.status ?? "—"} → ${b.status ?? "—"}`);
  return out;
}

/** A state in full, for a merge line: the merged-away event's last values. */
function valuesOf(s: RevisionState): string[] {
  const out = [magText(s), `depth ${depthText(s.depthKm)} km`];
  if (s.status !== null) out.push(s.status);
  return out;
}

/**
 * One line per revision, oldest first: ComCat's time for the change, then what
 * changed from the values it kept to the next state of the same event (its
 * next revision, or the event as it stands). A merge line gives the merged-away
 * event's last values instead, since its chain ends there.
 */
export function revisionLines(
  revisions: ApiRevision[],
  current: RevisionState,
  zone: Zone,
): string[] {
  return revisions.map((r, i) => {
    const parts = [fmtStamp(r.byUpdated, zone)];
    if (r.mergedFrom !== null) {
      parts.push(`merged from ${r.mergedFrom}`, ...valuesOf(r));
    } else {
      const next = revisions.slice(i + 1).find((x) => x.lineage === r.lineage);
      parts.push(...changesBetween(r, next ?? current));
    }
    const note = SOURCE_NOTE[r.source];
    if (note !== null) parts.push(note);
    return parts.join(" · ");
  });
}
