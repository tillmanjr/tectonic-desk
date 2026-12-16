---
status: current
covers:
  - packages/shared/src/depth.ts
  - apps/server/src/usgs/parse.ts
  - apps/server/src/repositories/events.ts
  - apps/server/src/routes/events.ts
  - apps/web/src/lib/depth.ts
  - apps/web/src/components/MapEvents.vue
  - apps/web/src/components/MapLegend.vue
  - apps/web/src/components/EventDetailBody.vue
  - apps/web/src/components/CatalogTable.vue
---

# Fixed depths

Date: 2026-12-15. Backlog item 5 from the Medium series. Decision D-021.

## Problem

Conventional depths (33 or 10 km in the NEIC PDE, 6 km in early SCSN, 0 km and others) were stored and coloured like computed ones. The research report counts 1,795 of 5,031 M5.5+ events in 2015-2025 and 2,455 of 6,057 in 1976-1989 at exactly 0, 5, 10, 15, 33 or 35 km.

## What ComCat says

The preferred origin product of a detail document carries `depth-type`, in two spellings (`operator assigned`, `OPERATOR_ASSIGNED`). Sampled on 2026-12-15:

| Event         | Depth   | `depth-type`                                        |
| ------------- | ------- | --------------------------------------------------- |
| usp000433k    | 33 km   | OPERATOR_ASSIGNED                                   |
| usp00043jd    | 5.1 km  | OPERATOR_ASSIGNED                                   |
| us7000nql2    | 10 km   | from modeling of broad-band P waveforms             |
| iscgem873953  | 35 km   | from location                                       |
| usp00043s3    | 38.3 km | CONSTRAINED_BY_DEPTH_PHASES                         |
| official…\_30 | 35 km   | none (the `official` catalog has no origin product) |

The exact-value rule is wrong both ways (a computed 35 km, an assigned 5.1 km), and the bulk formats don't carry the field: a QuakeML query has no `depthType`, and CSV's `depthError` is empty for PDE events. It is only in per-event detail documents.

## Decisions (the user's, 2026-12-15)

- **Hybrid signal.** Where the depth type is known it decides; otherwise a depth of exactly 0, 5, 10, 15, 33 or 35 km is a conventional value, probably fixed. One shared function, `depthStatus(depthKm, depthType)` in `packages/shared`, returns `fixed`, `conventional`, `computed` or `unknown` (no depth), so the map, panel and table agree.
- **Where the type comes from.** The detail pass stores it for the events it already fetches (those advertising a mechanism), at no extra request. The event panel asks `GET /api/events/:id/depth-type` when the type is unknown; the server reads the detail document, stores the type and answers. A revision that moves the depth clears the stored type.
- **Guards, after the independent review.** A type is stored only on a row still at the depth the detail describes (a detail older than the row may describe another, D-019). A stored `none` records that ComCat gives none, so it is not asked again. The endpoint looks up only stored events, one ComCat read per event at a time and two at once, and maps ComCat's 409 and 400 to 404. The panel keys its answers by event and depth.
- **Marks.** A hollow circle in the depth colour on the map and in the table's depth chip; a dashed ring in the depth colour around a beachball. The legend row appears only while a hollow marker is plotted, and links to the depth glossary entry.

## Scenarios

| #   | Given                                                                         | When                             | Then                                                                                               |
| --- | ----------------------------------------------------------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------- |
| F1  | an event at exactly 0, 5, 10, 15, 33 or 35 km with no known depth type        | the map draws it                 | a hollow circle in its depth colour                                                                |
| F2  | an event at 10 km whose depth type is from location or from waveform modeling | the map draws it                 | filled                                                                                             |
| F3  | an event at 5.1 km whose depth type is operator assigned                      | the map draws it                 | hollow                                                                                             |
| F4  | a 1980 PDE event at 33 km                                                     | its panel opens                  | "conventional value, probably fixed" at once, then "fixed (operator assigned)" once ComCat answers |
| F5  | the panel's lookup succeeded                                                  | the map next loads               | the event is drawn from the stored type                                                            |
| F6  | an event whose mechanism detail the ingest fetches                            | the detail pass runs             | its depth type is stored, with no extra request                                                    |
| F7  | a stored event with a depth type                                              | a newer revision moves its depth | the stored type is cleared                                                                         |
| F8  | an event without an origin depth type                                         | its panel opens                  | "ComCat gives no depth type"; the rule still governs the marker                                    |
| F9  | a hollow marker plotted                                                       | the legend is open               | a row explains hollow markers and links to the depth entry                                         |
| F10 | a fixed or probably fixed event                                               | the table shows it               | a hollow depth chip                                                                                |
| F11 | a fixed-depth event drawn as a beachball                                      | mechanisms are on                | a dashed ring in its depth colour                                                                  |
