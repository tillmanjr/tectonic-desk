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

Items 1 and 2 merged in #139 (D-019), item 3 in #140, item 4 (a scheduled, tiered re-read) in #142 (D-020) and item 5 (fixed depths) in #143 (D-021). Item 7 (the depth range in the aggregates, D-022) is on `feat/depth-range-aggregates`, and item 6 (revision history, D-023) on `feat/revision-history`. Once these ship, two articles can change. Article 1 says merges are written only to the log and calls it a gap, and it could get its run-ledger image back; its ending says "The ink is still owed." Article 2 says "Frozen means frozen", that a tiered schedule is "one of the next things I intend to add", that fixed depths "only struck me while writing this paragraph", and that the overview bars and Density ignore the depth range.

## 7. Small

- **Undecided, not a defect:** the refine bar's depth range narrows only the loaded events. The summary and grid queries carry time, minimum magnitude and box, so the overview bars and Density shading ignore depth. Article 2 says exactly this. Passing the depth range to `/api/events/summary` and `/api/events/grid` would make all three agree; decide whether it is wanted.
