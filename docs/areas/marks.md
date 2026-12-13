---
status: current
covers:
  - apps/web/src/lib/marks.ts
  - apps/web/src/lib/marks-nav.ts
  - apps/web/src/lib/matrix.ts
  - apps/web/src/lib/thumb.ts
  - apps/web/src/lib/notice.ts
  - apps/web/src/components/Mark*.vue
---

# Marks

Paths are relative to `apps/web` unless they start at the repo root.

- Marks: `src/lib/marks.ts` (`createMarks`, `MarksStore`, `MARK_TERMS`, `ALL_GROUP`; `localStorage` `tectonic.marks`, `createMarks(null)` in tests) under the `MARKS` key; `MARKS_NAV` (`MarksNav` in `keys.ts`, built in `App.vue`) is the only router access: `viewUrl` is the route minus `marks`/`show`, `overlay` reads them, `open/list/show/close/goTo` write them; `openHere(mark)` pushes `hereTarget(page, region, query, mark)` from `src/lib/marks-nav.ts` (Active Earth when the page lacks the kind's panel) and posts to the `NOTICE` store (`src/lib/notice.ts`, `createNotice`, one `role=status` strip rendered by `App.vue`). `moveGroup` orders the rail; `MarksIO.vue` at the rail's foot exports `exportDocument` as `exportFileName(now)` and imports through `parseMarks` into `merge` (`mergeDocuments`, `MergeReport`) or `replaceAll`. `MarkButton.vue` sits under both panel headers; the panel bodies are `EventDetailBody.vue` and `VolcanoDetailBody.vue` so `MarksOverlay.vue` (`MarkRow`, `MarkPanels`, `ConfirmButton`) can stack them. `MarkMatrix.vue` (with `MatrixArrow.vue`) over `src/lib/matrix.ts` (`pointOf`, `staircase`, `cardOf`, `nodeLines`, `compareTitle`) is the pairwise Compare view (`?show=matrix`): a staircase of edge cards read from the left node to the top node. Thumbnails: a mark's `frame` is `thumbFrameFor(region)` (the West Coast schematic for the West Coast view, the world for any other, a reader's own regions included), drawn by `MarkThumb.vue` over `src/lib/thumb.ts` and `src/lib/basemap-cache.ts` (`loadBasemapFor`, shared with `mapview.ts`; `resetMapCaches` clears it).
