---
status: current
covers:
  - apps/server/src/ingest/reread.ts
  - apps/server/src/ingest/backfill.ts
  - apps/server/src/repositories/catalog-windows.ts
---

# Scheduled re-read of the catalog

Date: 2026-12-15. Backlog item 4 from the Medium series. Decision D-020.

## Problem

Nothing ran the backfill on a schedule. Windows older than 30 days are frozen in `catalog_windows` and skipped until a manual `--force`, so catalog revisions (ISC-GEM and PDE reloads, reviewed magnitudes) never reached the store. Events 7 to 30 days old were revised only by a manual run: too old for the week feed, too young to freeze.

## Decisions (the user's, 2026-12-15)

- **Three tiers.** Unsettled (every window not yet frozen, so roughly the last 30 days): daily. Recent (frozen windows that ended within 3 years; ISC's Reviewed Bulletin runs about 24 months behind): weekly. Deep past (older frozen windows): every 30 days.
- **A rolling slice.** An hourly job re-reads the windows that are due, stalest first, up to a cap (6 frozen windows a pass). The first pass after deploy finds the whole deep past due; the cap spreads it over about five days, and from then on the windows stay staggered.
- **Every recorded range.** A range is a magnitude floor plus a bbox, as `catalog_windows` records them. Every range gets the same tiers; nothing is configured per range.
- **Deletions are counted, not applied.** A stored event in a re-read window and range that the re-read no longer returns is counted in the run's detail, with up to five sample ids. Nothing is deleted. An event revised below the range's floor also counts: it has left the range.

## Mechanism

- `ingest/reread.ts` plans and runs one pass, recorded as one `backfill` run whose detail says `scheduled: true` and lists each window with its tier. A pass with nothing due records no run, so the ledger does not fill with empty hourly rows.
- Due-ness comes from the store, so a restart neither skips nor repeats work: a frozen window is due when its `completed_at` is older than its tier's interval; a range's unsettled tier is due when no successful pass has re-read it in the last day (the run detail's `unsettled` list).
- The unsettled tier applies to live ranges only: those whose newest frozen window ended within the last year. It loads every window from the newest frozen one to now, which also catches a range up after a gap, and freezes those that have settled. A range loaded for a fixed past period stays fixed.
- Unsettled windows don't count against the cap. Frozen windows are re-stamped through `recordWindow` with the pass's run id, the time and the returned count.
- After the windows, one detail pass of up to 50 candidates, largest first.
- On an error after retries the pass fails like a backfill: windows already re-read keep their new stamps; the failed window keeps its old one and is due again next hour.
- `BACKFILL_SCHEDULE_ENABLED` (default true) and `BACKFILL_REREAD_INTERVAL_MS` (default one hour) sit under `INGEST_ENABLED`. The manual `backfill` CLI is unchanged.

## Scenarios

| #   | Given                                                                  | When                         | Then                                                                                                   |
| --- | ---------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------ |
| S1  | a frozen window due for its tier, with events ComCat has since revised | the pass runs                | the revisions are stored; the window's row has the pass's run id, completion time and event count      |
| S2  | a frozen window re-read within its tier's interval                     | the pass runs                | it is not fetched                                                                                      |
| S3  | an event 7 to 30 days old revised in ComCat                            | the next unsettled pass runs | the revision is stored                                                                                 |
| S4  | any pass that re-reads a window                                        | it finishes or fails         | one `backfill` ledger row, detail `scheduled: true`, with inserted, updated, skipped and merged counts |
| S5  | a restart                                                              | the server returns           | due-ness comes from the store: nothing re-read early, nothing skipped                                  |
| S6  | a window fails after retries                                           | the pass ends                | the run fails; that window keeps its old stamp; windows done earlier keep their new ones               |
| S7  | any pass                                                               | it runs                      | one request at a time, a pause after every page, at most the cap of frozen windows                     |
| S8  | ranges in `catalog_windows`                                            | a pass plans                 | each range is scheduled on the same tiers                                                              |
| S9  | more due windows than the cap                                          | the pass runs                | the unsettled tier first if due, then the stalest due windows up to the cap                            |
| S10 | a re-read window that no longer returns a stored event of its range    | the pass finishes            | the run detail counts it, by window, with sample ids; the event stays                                  |
| S11 | re-read events advertising a mechanism                                 | the pass finishes            | a capped detail pass, largest first                                                                    |
| S12 | an unsettled month that ended more than 30 days ago                    | the next unsettled pass runs | it freezes and joins the recent tier                                                                   |
| S13 | `INGEST_ENABLED=false` or `BACKFILL_SCHEDULE_ENABLED=false`            | the server starts            | no scheduled re-read runs                                                                              |
