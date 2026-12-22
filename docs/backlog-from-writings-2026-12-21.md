---
status: current
covers:
  - scripts/weekly-report-mirror.js
  - apps/server/src/volcano/client.ts
---

# Backlog from the Medium series: volcanoes (2026-12-21)

Problems found while preparing article 3 of "Data for a Geologist's Desk" (`../tectonic-desk-writings`), checked against `main` at 979a275 and on production on 2026-12-21. The article waits for these fixes, then tells the lapse as history. Each item says what is wrong, how it was seen, where to look, scenarios to turn into failing tests, and what the article needs. Delete an item when it ships, and tell the writings repo; delete the file when all four have.

Item 1 (the weekly report says how old it is) shipped in `fix/volcano-report-age`. 2's first step was done on 2026-12-21: GVP still serves the feed to Chrome on the dev PC (23 items). Item 3 (a reissued notice is not a change) shipped in `fix/volcano-notice-changes`. Next: the rest of 2 (see below), then 4.

## 2. The mirror stopped

- **Wrong:** the mirror runs only by hand (`docs/operations.md`, line 15, D-002), and the `feeds` branch it pushes to is gone from GitHub, so `WEEKLY_REPORT_MIRROR_URL` (`apps/server/src/volcano/client.ts`, lines 17–18) answers 404. The script's `git fetch origin feeds` fails without the branch.
- **Seen:** every `volcano_reports` run since 2026-11-25 fails with "https://volcano.si.edu/news/WeeklyVolcanoRSS.xml answered 403; mirror: …/feeds/WeeklyVolcanoRSS.xml answered 404" (115 such runs in the ledger on 2026-12-21). The last refresh from home was 2026-10-22.
- **Done on `fix/volcano-mirror` (D-027):** GVP still serves the feed to Chrome on the dev PC (2026-12-21; its newest report is dated 2 December). The script recreates `feeds` when it is missing, committing with git plumbing, and `docs/operations.md` documents the scheduled task with launchd and cron equivalents.
- **Left:** push `feeds` once (the first `pnpm feeds:mirror`) and register the scheduled task.
- **Scenarios:**
  - Given GVP publishes the week's report on Wednesday or Thursday, when the scheduled mirror next runs, then the site shows the new week within one server poll (6 hours).
  - Given the dev PC is off for a week, then the site keeps the old week and the tile marks it out of date; nothing fails silently.
  - Given the fix is in, then `feeds` exists on GitHub and the mirror URL answers 200.
- **Article:** beat 3's refusal story is three steps: scripts are refused, a datacenter browser is refused (2026-10-23), so a home machine does it on a schedule. The email to gvp@si.edu (sent 2026-10-22 20:18 Pacific) is unanswered as of 2026-12-21.

## 4. The GVP reference data does not show its date

- **Wrong:** the volcano list and eruption onsets come from a single pull, `pulledAt` 2026-10-17 (`apps/server/data/geo/`, `pnpm --filter @tectonic/server geo:volcanoes`), never refreshed. Nothing on screen dates it, so "continuing" eruptions and the onsets that "Earthquakes nearby" is timed against can be two months old.
- **Fix:** show "GVP data as of 17 October 2026" (from `meta.pulledAt`) where GVP data is shown: the panel's eruption record and the table. Refreshing the pull is welcome too; the date then follows.
- **Scenario:** given the reference data was pulled on 2026-10-17, when the volcano panel or table shows, then it says the GVP data is as of 17 October 2026.
- **Article:** beat 2 states the snapshot and its date.
