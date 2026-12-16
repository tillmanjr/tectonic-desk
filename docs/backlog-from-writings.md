---
status: current
covers:
  - apps/server/src/repositories/events.ts
  - apps/server/src/ingest/feed.ts
  - apps/server/src/ingest/details.ts
  - apps/server/src/ingest/backfill.ts
---

# Backlog from the Medium series

Problems found while writing "Data for a Geologist's Desk" (`../tectonic-desk-writings`), checked against `main` on 2026-12-15. Each item says what is wrong, how it was seen, where to look, a scenario to turn into the failing test, and what the published or drafted articles say about it, so the text can change when the code does. Delete an item here when it ships, and tell the writings repo.

Items 1 and 2 merged in #139 (D-019), item 3 in #140 and item 4 in #142 (D-020). Item 5 (fixed depths) is on `feat/fixed-depths` (D-021) and item 7 (the depth range in the aggregates) on `feat/depth-range-aggregates` (D-022). Once these ship, two articles can change. Article 1 says merges are written only to the log and calls it a gap; it could also get its run-ledger image back. Article 2 says "Frozen means frozen", that a tiered schedule is "one of the next things I intend to add", that fixed depths "only struck me while writing this paragraph", and that the overview bars and Density ignore the depth range.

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
