import type { ApiCoverage, ApiCoverageSpan, BBox } from "@tectonic/shared";
import type { ApiClient } from "./api.js";

/** The live feed's floor; anything below it reaches the catalogue only through a backfill. */
const FEED_FLOOR = 2.5;

const boxKey = (b: BBox): string =>
  `${String(b.minLon)},${String(b.minLat)},${String(b.maxLon)},${String(b.maxLat)}`;

/**
 * The day from which the catalogue is complete for a box at a floor, or null when no backfill
 * covers it: the start of the newest unbroken run of spans that are worldwide or for this very box,
 * at or below the floor. The live feed carries on from the newest span's end.
 */
export function completeFrom(
  spans: readonly ApiCoverageSpan[],
  box: BBox | null,
  floor: number,
): string | null {
  const key = box === null ? null : boxKey(box);
  const fits = spans
    .filter((s) => (s.bbox === null || s.bbox === key) && (s.minMag === null || s.minMag <= floor))
    .sort((a, b) => b.to.localeCompare(a.to));
  const [newest, ...older] = fits;
  if (newest === undefined) return null;
  let from = newest.from;
  for (const s of older) if (s.to >= from && s.from < from) from = s.from;
  return from.slice(0, 10);
}

/** What the status line says of a reader's region's window, or null when it needs no remark. */
export function coverageNote(
  complete: string | null,
  windowStart: string,
  floor: number,
): string | null {
  const m = `M${String(floor)}+`;
  if (complete === null) {
    return `Not backfilled at ${m} in this box; only what the live feed (M${String(FEED_FLOOR)}+) has kept.`;
  }
  return windowStart < complete
    ? `Complete at ${m} from ${complete} in this box; earlier events may be missing.`
    : null;
}

let loading: Promise<ApiCoverage> | null = null;
/** The coverage, fetched once; a failed load is forgotten so the next call retries. */
export function loadCoverageOnce(api: ApiClient): Promise<ApiCoverage> {
  if (loading !== null) return loading;
  const p = api.coverage();
  loading = p;
  p.catch(() => {
    loading = null;
  });
  return p;
}
/** Drops the cached coverage; for tests. */
export function resetCoverageCache(): void {
  loading = null;
}
