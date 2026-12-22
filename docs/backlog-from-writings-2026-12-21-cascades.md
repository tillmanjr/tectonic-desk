---
status: current
covers:
  - apps/server/src/volcano/parse.ts
  - apps/server/src/repositories/volcano-status.ts
  - apps/web/src/components/VolcanoTiles.vue
---

# Backlog from the Medium series: a range-wide bulletin (2026-12-21)

One more problem found while preparing article 3 of "Data for a Geologist's Desk" (`../tectonic-desk-writings`), after the four volcano items shipped (#160, #162). Checked against `main` at ed77499 and on production on 2026-12-21. Delete this file when it ships, and tell the writings repo.

## 5. A range-wide bulletin is listed as a volcano

- **Wrong:** HANS lists "Cascade Range" (`volcano_cd` `cas`, no `vnum`): the Cascades Volcano Observatory's weekly update for the whole range. `hansStatus` keys a row without a `vnum` on `volcano_cd` (`apps/server/src/volcano/parse.ts`, line 41), so the bulletin becomes a "volcano" with no number. It sits in the list beside real volcanoes and counts among them. It has no synopsis, because notices are fetched only for elevated volcanoes, so the panel shows a bare "Cascade Range, NORMAL/GREEN".
- **Seen:** production on 2026-12-21. `/api/volcanoes/status` and `/api/volcanoes/changes` both carry `key: "cas"`, `number: null`, notice `DOI-USGS-CVO-2026-12-18T16:44:49+00:00`. The notice, read through HANS `getNoticeFormatted` the same day, is headed "CASCADES VOLCANO OBSERVATORY WEEKLY UPDATE … CASCADE RANGE VOLCANOES" and says "All volcanoes are at normal levels". It names Mount Baker, Glacier Peak, Mount Rainier, Mount St. Helens, Mount Adams, Mount Hood, Mount Jefferson, Three Sisters, Newberry and Crater Lake: Washington and Oregon only, since California's Cascade volcanoes are the California Volcano Observatory's. USGS labels the bulletin correctly; the problem is how this site lists it.
- **Fix:**
  - A USGS entry without a `vnum` is a range-wide bulletin, not a volcano. List it as one, e.g. "Cascade Range · CVO weekly update", with the notice link and its synopsis.
  - Keep it out of volcano counts and out of status changes. Since #160 a reissued notice at the same level is no longer a change; check a bulletin cannot count through any other path.
  - Optional: show the latest bulletin on the panels of the volcanoes it names.
  - Not GeoNet entries without a GVP number: those are real volcanoes that have no Holocene GVP record (`GEONET_NUMBERS`, `apps/server/src/volcano/parse.ts`, line 11).
- **Scenarios:**
  - Given HANS lists `cas` (no `vnum`) at NORMAL/GREEN, when the volcano list and tiles show, then it appears as a range-wide bulletin with its notice link, and no volcano count includes it.
  - Given CVO issues next week's update, still NORMAL/GREEN, when the 7-day tile counts, then it adds no change.
  - Given a GeoNet volcano with no GVP number, then it is still listed and counted as a volcano.
- **Article:** beat 3 can use it as an example of an agency publishing for a range rather than a volcano, and of listing entries for what they are.
