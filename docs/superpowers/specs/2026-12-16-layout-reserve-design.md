---
status: current
covers:
  - apps/web/src/lib/page-shell.ts
  - apps/web/src/components/PageSkeleton.vue
  - apps/web/src/components/App.vue
  - apps/web/src/components/MajorEvents.vue
  - apps/web/src/components/VolcanoCards.vue
  - apps/web/index.html
  - apps/web/vite.config.ts
---

# Layout reserve: no jump on page load

## Problem

Measured on tectonicdesk.org on 2026-12-16 (desktop 1460×1036, warm cache), the Cumulative Layout Shift was 0.95 on Active Earth, 0.98 on Earthquakes and 1.00 on Volcanoes. Google counts anything over 0.25 as poor. About 0.91 of it is one shift: `App.vue` renders a page only once `/api/regions` has answered, so the first frame holds the top bar and the footer, and the whole page then pushes the footer below the fold. The rest comes from the card rows: "No events meet the threshold" (60 px) gives way to the cards (97 px per quake row, 147 px per volcano row) when the lists arrive. Fonts add 0.001. First paint was 120 to 180 ms on a warm cache, but it showed an almost empty page; on a cold load nothing paints until the 249 KB bundle has run.

## Decisions (the user's, 2026-12-16)

Reserve each block's space before its data arrives, paint a static shell before the JavaScript runs, and preconnect to the font host. Measure on production, read-only; iterate locally against production's `/api`.

## Mechanism

- `pageShell(path, stored, framed)` in `src/lib/page-shell.ts` returns the skeleton's HTML for a route: the blocks of the Earthquakes, Volcanoes or Active Earth page in order (the summary switch, summary tiles, card rows, refine bars, map frame, analysis frames), or an empty string for any other page. With the summary hidden (`summaryHiddenAt` set, D-030) it leaves out the tiles and card rows and keeps the switch. It uses the real classes (`.sumbar`, `.stats`, `.sectionlabel`, `.major`, `.filters.refine`, `.mapcard`, `.grid2`), so the stylesheet sizes it at every breakpoint. Text lines are a non-breaking space in the real line classes; a card row is one full-width box of a card's height (97 px quake, 147 px volcano), so the column count does not matter. The map frame has the region frame's aspect (1000×520 global, 1000×700 regional, from the route), with the tool bar and legend heights. The card rows come from the reader's stored settings, else the defaults.
- The function refers to nothing outside itself, so `shellScript()` wraps its source in a script that fills an empty `#app` with the framed shell (top bar with the title, the blocks, the footer). The site's CSP (`script-src 'self'`, `deploy/Caddyfile`) allows no inline script, so `vite.config.ts` emits it as `assets/page-shell-<hash>.js`, cached like the bundle, serves the same path in dev, and loads it from `index.html` after `#app`. The Vue skeleton (`PageSkeleton.vue`, while `region` is null and the regions have not failed) renders the same function's output, so the two cannot drift; a test runs the script's source and the import side by side.
- Not reserved: the volcano cards' "Range bulletins" line (D-028), one line of text that appears under the cards once the live status has loaded.
- Placeholder rows replace the card rows' note until the first list has arrived: `catalog.eventsReady` (false on a region switch, true once the preset load ends) for quakes, `liveAt` for volcanoes. The note still shows when a loaded list is empty.
- Placeholders are `aria-hidden`, muted boxes with no hover change and no animation.
- `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>` beside the stylesheet's own.

## Scenarios

| #   | Given / when                           | Then                                                                                                     |
| --- | -------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| P1  | regions not yet loaded, a page renders | its skeleton shows that page's blocks in order, and the footer follows them                              |
| P2  | regions and lists arrive               | production CLS under 0.1 on all three pages (measured in the browser after deploy)                       |
| P3  | the event list not yet loaded          | the quake card row shows placeholder rows, not "No events meet the threshold"; an empty loaded list does |
| P4  | the volcano live status not yet loaded | the volcano card row shows placeholder rows, not its note                                                |
| P5  | before the bundle runs                 | `index.html` paints the route's shell with the stored card rows; Manual and Space get the top bar only   |
| P6  | —                                      | the inlined shell and the Vue skeleton produce the same HTML for every page                              |
| P7  | —                                      | placeholders are `aria-hidden`, with no hover change and no animation                                    |

## Results

Measured as the baseline was (buffered layout-shift entries after a reload, warm cache). Local: the production build on 4710 with `/api` proxied to tectonicdesk.org, 1460×1036. Production: after the deploy of #153 on 2026-12-16, 1363×1054.

| Page        | CLS before (production) | After, local | After, production | What is left                                                           |
| ----------- | ----------------------- | ------------ | ----------------- | ---------------------------------------------------------------------- |
| Active      | 0.951                   | 0.002        | 0.002             | the region tabs filling in the top bar                                 |
| Earthquakes | 0.983                   | 0.031        | 0.036             | the 3 reserved card rows settling to the 2 that qualifying events fill |
| Volcanoes   | 0.997                   | 0.055        | 0.065             | the same, 3 reserved volcano rows to 2                                 |

P2 holds on desktop. The card rows can only reserve the reader's setting; fewer qualifying events than that leave space that closes when the list arrives (remembering the last row count per page would close most of it). First paint on production was 120 to 132 ms on a warm cache, as before. Not measured: iPad sizes (the browser window would not resize) and a cold-cache first paint.
