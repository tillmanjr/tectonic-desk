---
status: current
covers:
  - scripts/weekly-report-mirror.js
  - apps/server/src/volcano/client.ts
  - apps/server/src/repositories/volcano-status.ts
  - apps/server/src/repositories/volcano-reports.ts
  - apps/web/src/components/VolcanoTiles.vue
---

# Backlog from the Medium series: volcanoes (2026-12-21)

Problems found while preparing article 3 of "Data for a Geologist's Desk" (`../tectonic-desk-writings`), checked against `main` at 979a275 and on production on 2026-12-21. The article waits for these fixes, then tells the lapse as history. Each item says what is wrong, how it was seen, where to look, scenarios to turn into failing tests, and what the article needs. Delete an item when it ships, and tell the writings repo; delete the file when all four have.

Suggested order: 2's first step (does GVP still accept a home Chrome?), then 1, then the rest of 2, then 3 and 4.

## 1. The weekly report never says how old it is

- **Wrong:** `listReports` returns the newest weeks held, not weeks relative to now (`apps/server/src/repositories/volcano-reports.ts`, lines 38–43), and the tile says "entries in the latest weekly report" with no date (`apps/web/src/components/VolcanoTiles.vue`, line 32). A stale week reads as current.
- **Seen:** production on 2026-12-21. `GET /api/volcanoes/reports` holds one week only, 2026-10-15 (the report for 8 to 14 October, 27 entries). `GET /api/runs?kind=volcano_reports` shows no successful run since 2026-11-25 03:08 UTC. Before that, runs succeeded from the mirror, which still held the same October report. The site has never shown a later week.
- **Scenarios:**
  - Given the newest week held is 8 to 14 October and today is 21 December, when the volcano tile shows, then it names the week ("Report for 8–14 October 2026") and says it is out of date.
  - Given the newest week held is at most 8 days old, when the tile shows, then it names the week with no warning.
  - Given every recent fetch failed, when the tile shows, then it still shows what is held, dated, and nothing claims it is current.
- **Article:** beat 3 tells the lapse as it happened, and beat 4 can say the tile now dates the report.

## 2. The mirror stopped

- **Wrong:** the mirror runs only by hand (`docs/operations.md`, line 15, D-002), and the `feeds` branch it pushes to is gone from GitHub, so `WEEKLY_REPORT_MIRROR_URL` (`apps/server/src/volcano/client.ts`, lines 17–18) answers 404. The script's `git fetch origin feeds` fails without the branch.
- **Seen:** every `volcano_reports` run since 2026-11-25 fails with "https://volcano.si.edu/news/WeeklyVolcanoRSS.xml answered 403; mirror: …/feeds/WeeklyVolcanoRSS.xml answered 404" (115 such runs in the ledger on 2026-12-21). The last refresh from home was 2026-10-22.
- **First step:** `pnpm feeds:mirror --no-push` from the dev PC, to learn whether GVP still accepts a home Chrome. If it refuses that too, stop and tell the author: the article changes, and so does this item.
- **Fix:**
  - The script recreates `feeds` (an orphan branch holding only `WeeklyVolcanoRSS.xml`) when it is missing.
  - The author's decision: a Windows scheduled task on the dev PC runs `pnpm feeds:mirror` every 6 hours. It may later move to the Mac mini (M2) or the Ubuntu NUC, so keep the script free of Windows-only assumptions (`CHROME_PATH` already covers the browser), and document the task in `docs/operations.md` with a note on doing the same with launchd or cron.
- **Scenarios:**
  - Given GVP publishes the week's report on Wednesday or Thursday, when the scheduled mirror next runs, then the site shows the new week within one server poll (6 hours).
  - Given the dev PC is off for a week, then the site keeps the old week and item 1 marks it out of date; nothing fails silently.
  - Given the fix is in, then `feeds` exists on GitHub and the mirror URL answers 200.
- **Article:** beat 3's refusal story is three steps: scripts are refused, a datacenter browser is refused (2026-10-23), so a home machine does it on a schedule. The email to gvp@si.edu (sent 2026-10-22 20:18 Pacific) is unanswered as of 2026-12-21.

## 3. A reissued notice counts as a change

- **Wrong:** `recordStatuses` inserts a row when the level, the colour _or the notice time_ differs (`apps/server/src/repositories/volcano-status.ts`, lines 21–38), and `statusChanges` counts every row after the first (`:41-57`). A new notice at the same level counts as one of the tile's "agency level or colour changes in 7 days" (`VolcanoTiles.vue:37`).
- **Seen:** production on 2026-12-21. Of the 10 changes in 7 days, 7 are Kīlauea at ADVISORY/YELLOW throughout: HVO's daily notices during the pause before episode 59.
- **Fix:** keep the notice rows (they carry the synopsis history the panel shows), but count a row as a change only when its level or colour differs from the row before it for that volcano. Check the panel's record list still reads right (`apps/web/src/lib/deep/volcano.ts`, line 42 calls it "every level or colour this site has recorded").
- **Scenarios:**
  - Given Kīlauea gets a new HVO notice, still ADVISORY/YELLOW, when the 7-day tile counts, then Kīlauea adds no change, and its synopsis is the new notice's.
  - Given Great Sitkin goes from ADVISORY/YELLOW to WATCH/ORANGE, when the tile counts, then it counts one change.
  - Given a volcano's first recorded status, then it is still a baseline, not a change.
- **Not a bug:** HANS lists a "Cascade Range" entry that is not a single volcano. Leave it; the article notes it.

## 4. The GVP reference data does not show its date

- **Wrong:** the volcano list and eruption onsets come from a single pull, `pulledAt` 2026-10-17 (`apps/server/data/geo/`, `pnpm --filter @tectonic/server geo:volcanoes`), never refreshed. Nothing on screen dates it, so "continuing" eruptions and the onsets that "Earthquakes nearby" is timed against can be two months old.
- **Fix:** show "GVP data as of 17 October 2026" (from `meta.pulledAt`) where GVP data is shown: the panel's eruption record and the table. Refreshing the pull is welcome too; the date then follows.
- **Scenario:** given the reference data was pulled on 2026-10-17, when the volcano panel or table shows, then it says the GVP data is as of 17 October 2026.
- **Article:** beat 2 states the snapshot and its date.
