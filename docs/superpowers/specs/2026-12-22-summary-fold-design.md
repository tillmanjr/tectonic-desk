---
status: current
covers:
  - apps/web/src/lib/summary-fold.ts
  - apps/web/src/components/SummaryBar.vue
  - apps/web/src/lib/page-shell.ts
---

# Hiding the summary (2026-12-22)

The tiles and the live card bands (Major events, Elevated or changed, Space alerts) take most of a screen's height above the map. One switch, "Hide summary", folds them all into a single line of the key figures, on every page, and the same switch brings them back. Approved through a clickable mockup on 2026-12-22 (version 3: one switch, tiles included, arrivals stand out).

## What it hides

| Page         | Hidden                                                       | Stays                            |
| ------------ | ------------------------------------------------------------ | -------------------------------- |
| Active Earth | both tile rows, Major events, Elevated or changed, bulletins | the Refine bars, map, analysis   |
| Earthquakes  | the tiles, Major events                                      | the Refine bar, map, analysis    |
| Volcanoes    | the tiles, Elevated or changed, bulletins                    | the Refine bar, map, analysis    |
| Space        | the tiles, the alerts                                        | the window, Sun strip, the stack |

## New while hidden

The setting is `summaryHiddenAt` in `tectonic.settings`: null while the summary shows, otherwise when it was hidden. An item is new when its own time is later: an earthquake's origin time, a volcano's `levelSince` (a level or colour change), an alert's issue time. So "new" survives a reload and a region change, and an item that stops qualifying (out of the window, below the threshold) stops being counted on its own. An event that happened before the hide but reached the site after it is not counted; feed latency is minutes.

## Scenarios

| #   | Given                                                     | When                     | Then                                                                                                                                                     |
| --- | --------------------------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | default settings                                          | a page shows             | the tiles and card bands show as before, "Hide summary" above them                                                                                       |
| F2  | the summary shows                                         | the reader hides it      | the page's tiles and card bands go; one line of its key figures takes their place; the switch reads "Show summary"; `summaryHiddenAt` is now             |
| F3  | the summary is hidden                                     | the reader shows it      | everything returns; `summaryHiddenAt` is null                                                                                                            |
| F4  | the summary is hidden                                     | the reader changes page  | it stays hidden on every page; on Space the Sun strip stays                                                                                              |
| F5  | the summary is hidden                                     | the page reloads         | still hidden, before and after the data loads (the page shell reserves only the switch)                                                                  |
| F6  | hidden, then an earthquake card or volcano change arrives | the line shows           | the switch turns accent and reads "Show summary · N new"; a NEW chip per arrival, newest first, up to three then "+N"; a chip opens its event or volcano |
| F6b | arrivals came in while hidden                             | the reader shows it      | their cards keep an accent outline until the next hide; the switch is plain again                                                                        |
| F6c | an arrival no longer qualifies                            | the line shows           | its chip and its count go                                                                                                                                |
| F7  | the summary is hidden                                     | a tour or deep dive runs | the summary shows for the whole tour without changing the setting                                                                                        |
| F8  | each page                                                 | the line is built        | its own figures: earthquakes, volcanoes, both on Active Earth, the space-weather readings on Space                                                       |
