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

All seven items have merged: 1 and 2 in #139 (D-019), 3 in #140, 4 (a scheduled, tiered re-read) in #142 (D-020), 5 (fixed depths) in #143 (D-021), 7 (the depth range in the aggregates) in #145 (D-022) and 6 (revision history) in #146 (D-023). Once they are deployed, two articles can change. Article 1 says merges are written only to the log and calls it a gap, and it could get its run-ledger image back; its ending says "The ink is still owed." Article 2 says "Frozen means frozen", that a tiered schedule is "one of the next things I intend to add", that fixed depths "only struck me while writing this paragraph", and that the overview bars and Density ignore the depth range. Delete this file once the writings repo has been told.
