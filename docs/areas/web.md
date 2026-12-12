---
status: current
covers:
  - apps/web/src/router.ts
  - apps/web/src/main.ts
  - apps/web/src/components/App.vue
  - apps/web/src/lib/catalog.ts
  - apps/web/src/lib/keys.ts
  - apps/web/src/lib/settings.ts
  - apps/web/src/lib/refine.ts
  - apps/web/src/lib/table-filters.ts
  - apps/web/src/lib/hint.ts
  - apps/web/src/lib/beachball.ts
  - apps/web/src/lib/bowl.ts
  - apps/web/src/lib/density.ts
  - apps/web/src/lib/eras.ts
  - apps/web/src/lib/animation.ts
  - apps/web/src/lib/layers.ts
  - apps/web/src/lib/volcanoes.ts
---

# Web: shell, state and pages

Paths are relative to `apps/web` unless they start at the repo root. Maps are in [map.md](map.md), marks in [marks.md](marks.md), space weather in [space-weather.md](space-weather.md), tours and the manual in [tours-and-manual.md](tours-and-manual.md).

- `apps/web`: Vue 3 + Vite, vue-router. Templates render the SVG; d3-geo, d3-scale and d3-zoom are libraries (d3-selection and d3-transition only attach the zoom behaviour). No d3-axis: `ChartAxes.vue` renders ticks from `ticksOf(scale, count)`.
- State is a `Catalog`, a `StatusPoll`, a `Clock` and a `Theme`, created in `App.vue` and provided under the keys in `src/lib/keys.ts`. Tests mount components with `mountWith(component, ctx)` from `test/support/mount.ts`; `makeContext()` builds a loaded catalog over `fakeApi()`.
- Region and selection live in the route (`/:region`, `?event=id`); components call the injected `SELECT` function, never the router.
- Mechanism math (tensor, axes, classification, `planesOf`) is in `packages/shared/src/mechanism`; `src/lib/beachball.ts` only rasterises. Tests stub the canvas with `stubCanvas()`. Settings → Beachball: Bowl (`beachball` in `tectonic.settings`) draws the event panel's ball as the inside of the focal sphere: `src/lib/bowl.ts` (a height field over the equal-area disc, so 0° is the equal-area plot exactly; lightness-only shading with the rim's shadow; `settleTilt`), `bowlScene`/`drawBowl` in `beachball.ts`, `BowlBeachball.vue` (opens at `BOWL_TILT` 30°, settles to 0°, slider ±`BOWL_MAX_TILT`, ↻ replay, reduced motion opens at 0°). The settings menu is `v-show` so tours can flip `settings.beachball` while it is closed. Design: `docs/superpowers/specs/2026-11-24-concave-beachball-design.md`.
- Pages: `App.vue` is the shell (header, status line, shared stores, footer, route sync) and renders `EarthquakesPage`, `VolcanoesPage` or `ActiveEarthPage` from the route's `meta.page` (`earthquakes`, `volcanoes`, `active`; paths `/earthquakes/:region?`, `/volcanoes/:region?`, `/active/:region?`, `/` redirects to `/active` and a bare `/:region` to the earthquakes page for old links; `router.ts` has `pageOf`, `pagePath(page, region)` and `hasVolcanoes(page)`, which says which pages load the volcano store and render `VolcanoDetail`). Selecting an event drops `?volcano` and selecting a volcano drops `?event`, so one panel is open. Selecting either pans and zooms the map to it (`useQuakeLayer`/`useVolcanoLayer`) unless Settings → Auto-zoom event is off (`autoZoom` in `tectonic.settings`), which leaves the reader's view and only opens the panel. Maps are built on `useMapView` (`src/lib/mapview.ts`) inside `MapShell.vue`, which owns the shared toggles, lock, basemap, plates, teeth, faults and the aurora layer (`MapAurora.vue`, the aurora store's frame as bands over the night side through the frame's path; `MapShell` injects `AURORA`, holds the store running while `showAurora` is on and feeds `MapLegend` an `AuroraLegend` row); a page adds its markers in the `layers` slot. Volcano state lives in `src/lib/volcanoes.ts` (`createVolcanoStore`, classification helpers, filter parsing) under the `VOLCANOES`, `SELECT_VOLCANO` and `SET_VOLCANO_FILTER` keys; selection is `?volcano=`.
- Long windows: `createCatalog` loads a range by calling `summary` first, `chooseFloor` picks the list floor from the bands (requested, else 5/6/7 within `EVENT_LIMIT`), then `events` at that floor and `grid` at the requested floor when raised; the result is `catalog.stats` (`WindowStats`), with `requested`, `floor` (effective), `raised` and `windowTotal`. `MapDensity.vue` shades `cellRing` polygons (clockwise, `src/lib/density.ts`) with no pointer events; `MagnitudeTimeChart` switches to per-bin bars and maxima when `raised`; `src/lib/eras.ts` holds the 1964/1973/1976 marks; `animation.ts` steps by `unitFor(start, end)`. Test fakes: `fakeApi` answers `summary`/`grid` for one event, `raisedApi()` overflows the budget, `makeContext({ range })` loads a window.
- Active Earth: `CombinedMap.vue` puts `MapVolcanoes` under `MapEvents` on one `MapShell`; the map logic shared by `QuakeMap`, `VolcanoMap` and `CombinedMap` lives in `src/lib/layers.ts` (`useQuakeLayer`, `useVolcanoLayer`), the replay strip in `AnimationBar.vue`, the volcano legend rows in `VolcanoLegendRows.vue`. The summary rows (`StatsStrip`, `VolcanoTiles`) and the refine bars carry a 3 px left edge in their dataset's colour (`.stats.earthquakes` / `.stats.volcanoes`, `.filters.refine` / `.volcanoes`). Both refine bars render inside `RefineBar.vue` (collapsed summary from `src/lib/refine.ts`, click-to-toggle head (`.rhead`, role button), `Hide markers` bound to `catalog.hideMarkers` / `volcanoes.hideMarkers`, in-memory refs the maps honour). Cards render inside `CardGrid.vue`, clipped to `settings.current.value.cardRows` (`src/lib/settings.ts`, `SETTINGS` key, `localStorage` `tectonic.settings`; `createSettings(null)` in tests). `NearbyQuakes` dates quakes against `eruptionAnchor` with `offsetText`.
- Table filters: `src/lib/table-filters.ts` (`applyEventTableFilter`, `applyVolcanoTableFilter`, `activeEventColumns`/`activeVolcanoColumns`, `countriesOf`) over `RangeInputs.vue` and `TableFilterHead.vue`; `CatalogTable` and `VolcanoTable` keep their filter in a local ref (not the route), apply it after the store's filter and before sorting, and reset it on region change. Card detail lines (`.mcard .lines`) clamp at five.
- Hints: `v-hint` (`src/lib/hint.ts`) on the map toolbar and refine bars, one floating `role=tooltip` box after `HINT_DELAY_MS` (1 s) under the pointer's arrow, under the control on keyboard focus; on touch a hold of `TOUCH_HOLD_MS` shows it above the control and swallows the release's click, a tap on a non-acting element (info mark, label) shows it at once. Never use the browser's own tooltip: no `title` attribute and no svg `<title>` anywhere in a component (`test/components/NoNativeTooltips.test.ts` fails on one); chart marks take `v-hint` too, since the directive accepts svg elements. Tests read `data-hint`.
- Fetch feedback: `MapShell`'s `busy` (a `.mapbusy` status chip, layers dimmed) and `RefineBar`'s `busy`/`error` (`.rstate`: Updating…, ✓ Updated for `UPDATED_MS`, Not updated). `catalog.loading` is computed from the preset and range loads' own flags. Focal mechanisms start off (`showMech` false).
