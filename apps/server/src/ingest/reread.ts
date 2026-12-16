import { bboxString } from "../api/schemas.js";
import { listWindows, recordWindow } from "../repositories/catalog-windows.js";
import { idsInWindow, type UpsertResult } from "../repositories/events.js";
import {
  finishRun,
  startRun,
  unsettledReadSince,
  updateRunDetail,
} from "../repositories/ingest-runs.js";
import { addUpserts, defaultSleep, loadWindow, noUpserts, SETTLE_DAYS } from "./backfill.js";
import type { IngestContext } from "./context.js";
import { syncDetails, type DetailsResult } from "./details.js";
import { errorMessage } from "./feed.js";
import { windowsBetween, type Window } from "./windows.js";

const DAY_MS = 86_400_000;

/** How long a window's re-read stays fresh, by tier (design 2026-12-15, D-020). */
export const TIER_INTERVAL_MS = { unsettled: DAY_MS, recent: 7 * DAY_MS, deep: 30 * DAY_MS };
export type Tier = keyof typeof TIER_INTERVAL_MS;
/** Frozen windows that ended within this span are `recent`; ISC's reviews run ~24 months behind. */
const RECENT_MS = 3 * 365 * DAY_MS;
/**
 * A range whose newest frozen window ended within this span is live and gets the
 * unsettled tier, which also catches it up to now. Older ranges were loaded for a
 * fixed period and stay fixed.
 */
const LIVE_MS = 365 * DAY_MS;
const SAMPLE = 5;

export interface RereadOptions {
  /** Frozen windows per pass; unsettled windows don't count. */
  maxWindows?: number;
  /** Detail candidates fetched after the windows; 0 leaves them to the feeds. */
  detailLimit?: number;
  pageLimit?: number;
  pauseMs?: number;
  settleDays?: number;
  sleep?: (ms: number) => Promise<void>;
}

/** A recorded backfill range: a magnitude floor and a box, as `catalog_windows` keys them. */
interface Range {
  minMag: number | null;
  bbox: string | null;
}

export interface PlannedWindow extends Window, Range {
  tier: Tier;
}

interface MissingWindow extends Range {
  from: string;
  to: string;
  count: number;
  sample: string[];
}

export interface RereadResult {
  /** Null when nothing was due and no run was recorded. */
  runId: number | null;
  windows: PlannedWindow[];
  events: UpsertResult;
  /** Stored events of the re-read windows' ranges that ComCat no longer returned. */
  missing: number;
  details: DetailsResult;
}

const rangeKey = (r: Range): string => `${String(r.minMag)}|${String(r.bbox)}`;

const label = (w: PlannedWindow) => ({
  tier: w.tier,
  from: w.from.toISOString(),
  to: w.to.toISOString(),
  minMag: w.minMag,
  bbox: w.bbox,
});

/** Every live range's unsettled windows if its daily pass is due, then the stalest due frozen windows. */
async function plan(ctx: IngestContext, now: Date, cap: number): Promise<PlannedWindow[]> {
  const rows = await listWindows(ctx.db);
  const newest = new Map<string, { range: Range; to: Date }>();
  for (const r of rows) {
    const seen = newest.get(rangeKey(r));
    if (!seen || r.to > seen.to) {
      newest.set(rangeKey(r), { range: { minMag: r.minMag, bbox: r.bbox }, to: r.to });
    }
  }

  const unsettled: PlannedWindow[] = [];
  for (const { range, to } of newest.values()) {
    if (now.getTime() - to.getTime() > LIVE_MS) continue;
    const since = new Date(now.getTime() - TIER_INTERVAL_MS.unsettled);
    if (await unsettledReadSince(ctx.db, range, since)) continue;
    for (const w of windowsBetween(to, now)) {
      unsettled.push({ ...w, minMag: range.minMag, bbox: range.bbox, tier: "unsettled" });
    }
  }

  const tierOf = (to: Date): Tier =>
    now.getTime() - to.getTime() <= RECENT_MS ? "recent" : "deep";
  const frozen = rows
    .filter((r) => now.getTime() - r.completedAt.getTime() >= TIER_INTERVAL_MS[tierOf(r.to)])
    .sort((a, b) => a.completedAt.getTime() - b.completedAt.getTime())
    .slice(0, cap)
    .map((r): PlannedWindow => ({
      from: r.from,
      to: r.to,
      minMag: r.minMag,
      bbox: r.bbox,
      tier: tierOf(r.to),
    }));
  return [...unsettled, ...frozen];
}

/**
 * One scheduled pass over the recorded catalog: re-reads what is due by tier,
 * re-stamps or freezes the windows, counts stored events ComCat no longer
 * returns, and runs a capped detail pass. Records one `backfill` run, or none
 * when nothing is due.
 */
export async function rereadCatalog(
  ctx: IngestContext,
  opts: RereadOptions = {},
): Promise<RereadResult> {
  const now = ctx.now();
  const settled = now.getTime() - (opts.settleDays ?? SETTLE_DAYS) * DAY_MS;
  const windows = await plan(ctx, now, opts.maxWindows ?? 6);
  const result: RereadResult = {
    runId: null,
    windows,
    events: noUpserts(),
    missing: 0,
    details: { candidates: 0, fetched: 0, failed: 0, mechanismsUpserted: 0, eventsMerged: 0 },
  };
  if (windows.length === 0) return result;

  const unsettled = [
    ...new Map(
      windows
        .filter((w) => w.tier === "unsettled")
        .map((w): [string, Range] => [rangeKey(w), { minMag: w.minMag, bbox: w.bbox }]),
    ).values(),
  ];
  const base = { scheduled: true, windows: windows.map(label), unsettled };
  const missing: MissingWindow[] = [];
  const runId = await startRun(ctx.db, "backfill", base, now);
  result.runId = runId;
  try {
    for (const w of windows) {
      const bbox = w.bbox === null ? undefined : bboxString.parse(w.bbox);
      const load = await loadWindow(ctx, w, {
        source: "reread",
        minMagnitude: w.minMag,
        bbox,
        pageLimit: opts.pageLimit ?? 20_000,
        pauseMs: opts.pauseMs ?? 1_000,
        sleep: opts.sleep ?? defaultSleep,
      });
      result.events = addUpserts(result.events, load.events);
      const returned = new Set(load.ids);
      const stored = await idsInWindow(ctx.db, { ...w, bbox });
      const gone = stored.filter((id) => !returned.has(id)).sort();
      if (gone.length > 0) {
        result.missing += gone.length;
        missing.push({
          from: w.from.toISOString(),
          to: w.to.toISOString(),
          minMag: w.minMag,
          bbox: w.bbox,
          count: gone.length,
          sample: gone.slice(0, SAMPLE),
        });
      }
      if (w.to.getTime() <= settled) {
        await recordWindow(ctx.db, {
          from: w.from,
          to: w.to,
          minMag: w.minMag,
          bbox: w.bbox,
          events: load.ids.length,
          pages: load.pages,
          runId,
          completedAt: ctx.now(),
        });
      }
    }
    const detailLimit = opts.detailLimit ?? 50;
    if (detailLimit > 0) {
      result.details = await syncDetails(ctx, { limit: detailLimit, order: "mag" });
    }
    await updateRunDetail(ctx.db, runId, { ...base, missing });
    await finishRun(
      ctx.db,
      runId,
      {
        ok: true,
        eventsInserted: result.events.inserted,
        eventsUpdated: result.events.updated,
        eventsSkipped: result.events.skipped,
        detailsFetched: result.details.fetched,
        mechanismsUpserted: result.details.mechanismsUpserted,
        eventsMerged: result.events.merged + result.details.eventsMerged,
      },
      ctx.now(),
    );
    ctx.log.info({ runId, windows: windows.length, missing: result.missing }, "re-read complete");
    return result;
  } catch (err) {
    await finishRun(ctx.db, runId, { ok: false, error: errorMessage(err) }, ctx.now());
    throw err;
  }
}
