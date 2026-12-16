---
status: current
covers:
  - apps/server/src/repositories/events.ts
  - apps/server/src/ingest/feed.ts
  - apps/server/src/ingest/details.ts
  - apps/server/src/ingest/backfill.ts
  - apps/server/src/ingest/scheduler.ts
  - apps/server/src/usgs/shakemap.ts
---

# Backlog from the Medium series

Problems found while writing "Data for a Geologist's Desk" (`../tectonic-desk-writings`), checked against `main` on 2026-12-15. Each item says what is wrong, how it was seen, where to look, a scenario to turn into the failing test, and what the published or drafted articles say about it, so the text can change when the code does. Delete an item here when it ships, and tell the writings repo.

Suggested order: 1 and 2 first (small, and they make the run ledger honest), then 3, then 4. Item 3 is a migration and gets an independent review.

## 1. Every poll rewrites unchanged events

- **Wrong:** `upsertEvents` updates a row when `excluded.updated >= events.updated` (`apps/server/src/repositories/events.ts:128`). An event whose `updated` has not changed passes, so every feed poll rewrites every event in the feed and counts it as updated.
- **Seen:** `GET /api/runs?kind=feed_day&limit=20` on 2026-12-15: about 40 `eventsUpdated` and 0 `eventsSkipped` on every five-minute run. The research report of 2026-10-17 (`docs/research/earthquake-history.md` 2.6 and 3.2) predicted it: dead tuples, index bloat, and thousands of "updated" rows after any catalog reload.
- **Fix:** `>` instead of `>=`. Check the detail path (`processCandidate` upserts the event from the detail document) and the backfill's settle-period reloads still behave; both should skip an unchanged event.
- **Scenario:** given a stored event with `updated` T, when the feed brings the same event with `updated` T, then the row is not rewritten and the run counts it as skipped; when it brings `updated` T+1, then the row is rewritten and counted as updated.
- **Articles:** article 1 (published) no longer says a quiet catalog is left alone, and dropped its run-ledger image because the image showed this.

## 2. One event's detail is fetched on every run

- **Wrong:** every day-feed run on 2026-12-15 shows `detailsFetched: 1` and `mechanismsUpserted: 1`: the same candidate, apparently, every five minutes. Not traced to an event yet.
- **Lead:** `syncDetails` marks a candidate checked with the detail document's `updated` (`markDetailChecked(tx, id, event.updated)` in `apps/server/src/ingest/details.ts`), while `listDetailCandidates` compares `detail_checked_updated < updated`, where `updated` came from the feed (`apps/server/src/repositories/events.ts:353`). If the detail document's `updated` is older than the feed's (CloudFront caching, separate generation), or the detail answers under another id (an alias), the stored value never catches up and the event qualifies forever. First step: find the row with `detail_checked_updated < updated` that survives a run, and compare the two `updated` values for it.
- **Fix (if the lead holds):** mark with the stored row's `updated` (or the greater of the two), and key the mark on the id the detail answered with as well as the candidate id.
- **Scenario:** given an event whose feed `updated` is T+1 and whose detail document says T, when the detail pass runs twice, then the second run does not fetch it again.
- **Articles:** none directly; it is visible in any run-ledger image.

## 3. Merges reach only the log

- **Wrong:** `upsertEvents` counts alias deletions in `merged`, and `syncFeed` logs it ("feed sync complete") but does not write it to `ingest_runs` (`apps/server/src/ingest/feed.ts:33-46`). The backfill adds it up and drops it the same way. A catalog re-keying events is visible only in logs.
- **Fix:** an `events_merged` column on `ingest_runs` (migration), written by the feed, detail and backfill runs, returned by `/api/runs` as `eventsMerged`.
- **Scenario:** given a stored event `a`, when a feed brings event `b` whose `ids` lists `a`, then `a` is deleted and that run's ledger row says `eventsMerged: 1`.
- **Review:** a migration; it gets an independent reviewer with the brief and the diff.
- **Articles:** article 1 says merges are written only to the log and calls it "a gap, and one I mean to close". Once this and 1 and 2 ship, article 1 could get its run-ledger image back.

## 4. No scheduled backfill; frozen windows are never re-read

- **Wrong:** nothing runs the backfill on a schedule. Windows older than 30 days are frozen in `catalog_windows` and skipped until someone runs `--force`, so catalog reloads (ISC-GEM, PDE) never reach the store. Events 7 to 30 days old are revised only by a manual run: too old for the hourly week feed, too young to freeze. Between 2026-10-17 and 2026-12-15, ComCat's global M5.5+ count for the 1950s went from 2,498 to 2,500 and M4.5+ for the 1960s from 4,965 to 4,969; the store has neither change.
- **Fix:** a backfill on a predictable, tiered schedule: the unsettled weeks often, recent years less often, the deep past rarely. Intended as a near-term addition. Settle the tiers and intervals in a short design note first (scenarios before mechanism); it shares the USGS rate budget with the feeds, so keep its pace polite and its runs in the ledger.
- **Scenario (to be refined in the design):** given a frozen window whose events ComCat has since revised, when the scheduled pass for that tier runs, then the revisions are in the store and the window's ledger row is re-stamped.
- **Articles:** article 2 (drafted) says "Frozen means frozen", sets the site's age (first commit 2026-10-13) against the windows, and says a tiered schedule is "one of the next things I intend to add".

## 5. Fixed depths are not flagged

- **Wrong:** conventional depths, exactly 33 or 10 km in the NEIC PDE and 6 km in early SCSN, are stored and colored like measured ones. The research report counts 1,795 of 5,031 M5.5+ events in 2015-2025 and 2,455 of 6,057 in 1976-1989 at exactly 33/10/0/15/5/35 km.
- **Fix:** decide what marks a depth as conventional (ComCat's own depth-type or error fields where the event has them, else the exact values by network and era), then show it: a muted marker or a hollow depth swatch, "fixed" beside the depth in the panel, and a legend row. Needs a short design note.
- **Scenario:** given a 1980 PDE event at exactly 33.0 km, when its panel opens, then the depth reads as fixed, not measured.
- **Articles:** article 2 says this "only struck me while writing this paragraph" and that it is on the list.

## 6. No revision history

- **Wrong:** a revision overwrites the event row; the earlier magnitude, depth and type are gone.
- **Fix:** an `event_revisions` table (or similar) written when an upsert changes a scientific field, so the panel can show how a magnitude settled. A design note first: which fields, how long to keep them, and what the backfill's bulk reloads do to it.
- **Scenario:** given an event stored at mb 4.9, when the feed brings the same id at Mww 5.1 with a newer `updated`, then both values are kept with their times and the panel can list them.
- **Articles:** article 1's ending says the store is pencil, not ink, and "The ink is still owed."

## 7. Small

- **ShakeMap comment:** `apps/server/src/usgs/shakemap.ts:7` says the medium MMI grid is "about 150 × 150 nodes". On 2026-12-15 it was 279 × 218 for nc75442207 and 151 × 151 for us6000u1z5; the size varies by event.
- **Undecided, not a defect:** the refine bar's depth range narrows only the loaded events. The summary and grid queries carry time, minimum magnitude and box, so the overview bars and Density shading ignore depth. Article 2 says exactly this. Passing the depth range to `/api/events/summary` and `/api/events/grid` would make all three agree; decide whether it is wanted.
