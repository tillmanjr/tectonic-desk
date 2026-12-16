---
status: current
covers:
  - apps/server/src/repositories/events.ts
  - apps/server/src/ingest/feed.ts
  - apps/server/src/ingest/details.ts
  - apps/server/src/ingest/backfill.ts
  - apps/server/src/ingest/scheduler.ts
---

# Backlog from the Medium series

Problems found while writing "Data for a Geologist's Desk" (`../tectonic-desk-writings`), checked against `main` on 2026-12-15. Each item says what is wrong, how it was seen, where to look, a scenario to turn into the failing test, and what the published or drafted articles say about it, so the text can change when the code does. Delete an item here when it ships, and tell the writings repo.

Items 1 and 2 (unchanged events rewritten on every poll; one detail fetched every run) and the ShakeMap comment are fixed on `fix/ingest-ledger` (D-019). Suggested order for the rest: 3, then 4. Item 3 is a migration and gets an independent review.

## 3. Merges reach only the log

- **Wrong:** `upsertEvents` counts alias deletions in `merged`, and `syncFeed` logs it ("feed sync complete") but does not write it to `ingest_runs` (`apps/server/src/ingest/feed.ts:33-46`). The backfill adds it up and drops it the same way. A catalog re-keying events is visible only in logs.
- **Fix:** an `events_merged` column on `ingest_runs` (migration), written by the feed, detail and backfill runs, returned by `/api/runs` as `eventsMerged`.
- **Scenario:** given a stored event `a`, when a feed brings event `b` whose `ids` lists `a`, then `a` is deleted and that run's ledger row says `eventsMerged: 1`.
- **Review:** a migration; it gets an independent reviewer with the brief and the diff.
- **Articles:** article 1 says merges are written only to the log and calls it "a gap, and one I mean to close". Once this ships, article 1 could get its run-ledger image back (items 1 and 2 have).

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

- **Undecided, not a defect:** the refine bar's depth range narrows only the loaded events. The summary and grid queries carry time, minimum magnitude and box, so the overview bars and Density shading ignore depth. Article 2 says exactly this. Passing the depth range to `/api/events/summary` and `/api/events/grid` would make all three agree; decide whether it is wanted.
