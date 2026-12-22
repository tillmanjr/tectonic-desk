---
kind: log
---

# Decision log

This log is append-only. Never edit or remove an entry. Supersede it with a new one instead.

Entries D-001 to D-012 were recorded retroactively on 2026-12-11 from project memory.

## D-001 · 2026-10-17 · Century backfill runs newest to oldest, with a window ledger

The earthquake catalogue back to 1900 loads newest first. Frozen spans are tracked in a `catalog_windows` ledger (30-day settle period) rather than by partitioning.

## D-002 · 2026-10-23 · The volcano weekly report comes from a mirror

volcano.si.edu refuses every non-browser client and every datacenter address. The report is mirrored to the `feeds` branch by `pnpm feeds:mirror` from the dev PC. The server tries the feed first, then `WEEKLY_REPORT_MIRROR_URL`.

## D-003 · 2026-10-22 · UI features start from a mockup

The user approves a visual mockup before UI work is built. This is now a global rule.

## D-004 · 2026-10-24 · Field overlays come from GMT data grids, not pictures

Rasters are pre-rendered from GMT `earth_faa_06m` / `earth_mag4km_06m` and USGS DDS-9 GXF. The GMT 02m tiles are JPEG 2000, and the USGS SDD GeoTIFFs are RGB pictures, not data.

## D-005 · 2026-10-25 · Aurora retention 72 h; hemispheric power keyed by forecast time

72 h rather than 24 h, to cover solar-wind transit. The table's observation column is the run time, which caused a bug when used live.

## D-006 · 2026-10-24 · Credit every external data source in both the footer and the README

## D-007 · 2026-10-24 · Pin and Probe parked

Parked until the user brings a use case.

## D-008 · 2026-11-22 · ShakeMap only (option 1)

A modelled intensity-prediction fallback is to be offered later as an option.

## D-009 · 2026-11-24 · No long PR stacks

A 36-branch stack collapsed under squash merges. It was replaced by one PR (#118), merged with a merge commit. Prefer one PR per sizeable feature. This is now a global rule.

## D-010 · 2026-11-24 · Deep dives have their own Help section; the Field manual page plus ◆ marks for browsing

Quick tours stay in the "?" menu. The browsing UI was chosen from five mockups (B plus D).

## D-011 · 2026-11-28 · Field overlays only at 150°E

Global map centring is free, but field rasters draw only at the 150°E detent. WASM was judged no help.

## D-012 · 2026-11-14 · pnpm overrides for undici, fast-uri, glob and minimatch

These patch advisories whose upstream parents hadn't moved. Drop them when they do.

## D-013 · 2026-12-11 · Adopt ai-rules tooling

`.ai-rules.json` sets up three things:

- **redfirst:** `apps/*/src`, `packages/*/src` and `scripts` need a failing test first.
- **doccheck.**
- **pre-push:** the exact CI sequence (lint, format:check, typecheck, test:coverage, build), which blocks on failure. This closes the gap that broke deploys three times when the local checks didn't match CI.

The baseline passed on 4 of 5 runs. The one failure collected only 121 of 125 web test files, right after a branch switch (suspected Syncthing race; see `docs/testing.md`).

## D-014 · 2026-12-11 · Research reports brought onto main

Merged specs cited three research reports that existed only on the unmerged branches `research/earthquake-history` and `research/data-sources` (found by doccheck D3). The three files were copied onto main as they are, with prettier formatting only. The two research branches can now be deleted. The old `docs/superpowers/plans` are out of doccheck's scope: they are one-off scripts that have already run, not append-only logs.

## D-015 · 2026-12-12 · CLAUDE.md split into rules plus area specs

The 34 KB CLAUDE.md became about 2 KB of rules with links. Its descriptions moved word for word into seven area specs under `docs/areas/`, and its production notes moved to `docs/operations.md`. A doc review found no meaning lost.

Rules that are new to CLAUDE.md, with their sources:

- **The iPad is the primary device.** From the 2026-11-22 hints work, kept in project memory.
- **Small corner controls rather than a crowded map toolbar.** The user's stated preference, kept in project memory.
- **Prettier checks `docs/`.** On 2026-11-22 a design note failed prettier after merge and broke the deploy.
- **Byte-exact fixtures.** See `docs/testing.md`.
- **Credit every source.** See D-006.

The same review fixed stale statements in the README and STATUS: the space window's limit, coverage scope, the project description, and what "Pin and Probe" means.

## D-016 · 2026-12-12 · Host port block 4710–4713

The defaults (Vite 5173, API 3000, Postgres 5433, local prod stack 8080) broke the global Ports rule and collided with other projects. Nothing was listening in the 4710s, and no project in the code folder uses them.

| Port | Use                                                              |
| ---- | ---------------------------------------------------------------- |
| 4710 | Vite (`strictPort`, so a clash fails loudly instead of drifting) |
| 4711 | API (also the `PORT` default)                                    |
| 4712 | Postgres on the host                                             |
| 4713 | the local `prod` profile stack                                   |

Container-internal ports stay as they are, so production is unchanged. Each existing local `.env` and the running Postgres container need a one-time update.

## D-017 · 2026-12-12 · Readers' own regions live in the browser; their window opens the map

Readers can define regions of their own (design: `docs/superpowers/specs/2026-12-12-custom-regions-design.md`). They are kept in `localStorage` with export and import, and the form, status line and tour all say they are saved on this device only. Server storage waits for sign-in.

A custom region's window becomes the Refine bar's default range, so the map, table and charts open on it. The presets keep the 30-day default; their own `days` still set only the summary tiles. The user chose this on 2026-12-12 over two alternatives: applying a region's window to the presets too (Global would open on 7 days), or calling the field a summary window.

The near-fault filter measures from the epicentre to the mapped surface trace and ignores dip. The user accepted this for the first release, and the manual and glossary say so. Fault picking covers the West Coast US file only; whether to bring in a global active-fault source is a later review.

## D-018 · 2026-12-12 · Custom regions sit behind Settings → Labs

Custom regions are opt-in. Settings has a Labs row that folds open, and its Custom regions toggle is off by default (`labs.customRegions` in `tectonic.settings`). While it is off, the region tabs show no custom regions, no More menu and no ＋. Saved regions stay in the browser untouched. A link to a custom region opens Global with the notice "Custom regions are off (Settings → Labs)", and turning the toggle off while one is open does the same and closes the form. The deep dive and glossary stay in the Field manual and say where to turn the feature on. The orientation tour mentions ＋ only while the toggle is on, through a step's `extra` line. The user chose each of these on 2026-12-12; the folding row was chosen over a flyout submenu because it suits touch.

## D-019 · 2026-12-15 · A detail check never stamps behind the stored revision

Every day-feed run fetched one detail document. The event was ci41581216 (M 2.45 ml, 2026-11-28): the store held `updated` 2026-12-02T18:25:09.990Z, while ComCat's detail and query both now answer 18:24:46.280Z with the same types, magnitude and focal mechanism. ComCat's stamp moved backwards, most likely because a product was retracted. The upsert ignores an older stamp, and the check was marked with the detail's stamp, so the event stayed a detail candidate forever.

The check is now stamped with the later of the two, and on the id the detail answered with as well as the candidate id. The alternative, letting a detail document overwrite the row whatever its stamp, would follow ComCat's rollbacks, but a stale cached detail would then roll back a newer feed revision and set up a fetch loop of its own. The cost of the chosen rule: a row can keep a stamp ComCat has withdrawn, and a revision stamped between the two values would be skipped. Revision history (backlog item 6) is where rollbacks would become visible.

## D-020 · 2026-12-15 · The catalog is re-read on a tiered schedule

Backlog item 4. An hourly job re-reads every range recorded in `catalog_windows`. Windows not yet frozen are re-read daily, frozen windows that ended within three years weekly, and older ones every 30 days. Each pass takes at most six frozen windows, stalest first. The user chose these on 2026-12-15, over two tiers (slower to pick up ISC-reviewed revisions) and an aggressive schedule (about four times the requests). They also chose a rolling slice over one long sweep (short runs, and a deploy cannot cut one off halfway) and every recorded range over global only.

A re-read counts stored events of its range that ComCat no longer returns, with sample ids in the run detail, and deletes nothing. Deleting needs rules for overlapping ranges first, and the counts will show whether it matters. Due-ness comes from the store, not from timers, so deploys neither skip nor repeat work. Design: `docs/superpowers/specs/2026-12-15-scheduled-reread-design.md`.

## D-021 · 2026-12-15 · Fixed depths: ComCat's depth type where known, the conventional values otherwise

Backlog item 5. ComCat records how a depth was found as `depth-type` on the preferred origin product (operator assigned, from location, from waveform modeling, constrained by depth phases). Samples taken on 2026-12-15 showed the exact-value rule is wrong in both directions: usp00043jd is operator assigned at 5.1 km, and ISC-GEM's 35 km depths are computed. The field is only in per-event detail documents: QuakeML queries carry no depth type, and CSV's `depthError` is empty for PDE events.

The user chose a hybrid on 2026-12-15. A stored depth type decides. Without one, a depth of exactly 0, 5, 10, 15, 33 or 35 km counts as conventional and probably fixed. The detail pass stores the type for the events it already fetches, the event panel looks it up on demand, and a revision that moves the depth clears it. The user rejected fetching the detail of every round-depth event: hundreds of thousands of requests, and it would still miss fixed depths at odd values. They also rejected the rule alone. Fixed and probably fixed depths are drawn hollow, with a dashed ring round a beachball, and the legend row shows only while one is plotted. Design: `docs/superpowers/specs/2026-12-15-fixed-depths-design.md`.

## D-023 · 2026-12-15 · Revisions are kept: origin and size, every source, forever

Backlog item 6. A revision used to overwrite the event row. The user chose on 2026-12-15 to keep history for the origin and size fields: magnitude and type, depth, epicentre, origin time and review status. The depth type joins once fixed depths (D-021) is on main. Revisions from every source are kept, labelled, with no expiry, because a catalog reload's bulk revisions are the history most worth keeping. The event panel shows a collapsed "Revisions (n)" list, and nothing appears on the map. When ComCat re-keys an event, its history moves to the surviving id and the merge is listed. The user preferred that to dropping the history with the merged-away row. History starts at deploy. Design: `docs/superpowers/specs/2026-12-15-revision-history-design.md`.

## D-022 · 2026-12-15 · The depth range narrows a window's aggregates too

Backlog item 7. The refine bar's depth range used to narrow only the loaded list. The summary and grid queries ignored it, so on a loaded window the overview bars and Density shading counted every depth. The user chose on 2026-12-15 to make the three agree. `/api/events`, `/summary`, `/grid` and `/count` take inclusive `minDepth`/`maxDepth`, and the web sends them with a window's loads and reloads the window when they change. The preset view loads its list unchanged and still narrows depth in the browser; the magnitude ceiling stays browser-side. This supersedes the phase-2 history design's statement that the depth bounds stay browser-side. Restored here on 2026-12-16: the conflict resolution that merged #146 dropped it from its place before D-023.

## D-024 · 2026-12-16 · A revision keeps the depth type, which never makes one on its own

D-023 left the depth type out until fixed depths (D-021) reached main. The user chose on 2026-12-16 to keep it as a snapshot: each revision row also holds the depth type the event had (migration 0009, `event_revisions.depth_type`, null for rows kept before it and for events whose type was never read). A change of type alone writes no revision, because most changes are a type being learned for the first time, from the panel lookup or the detail pass, not ComCat revising its solution. The user rejected also recording a change from one known type to another, which would have needed `storeDepthType` to write revisions too. The panel marks a kept depth "(fixed)" or "(probably fixed)" by the D-021 rule, so a pre-0009 row at a conventional depth reads as probably fixed.

## D-025 · 2026-12-16 · Pages reserve their layout before data, and paint a shell before the bundle

Production measured a Cumulative Layout Shift of 0.95 to 1.00 on the three data pages, nearly all of it the page appearing only after `/api/regions`. The user chose on 2026-12-16 to reserve each block's space (a skeleton in the real classes while the regions load, placeholder card rows until the lists arrive), to paint the same skeleton from a static script before the bundle runs, and to preconnect to the font host; measured read-only on production and locally against production's `/api`. The script is a hashed same-origin file rather than inline because the site's CSP is `script-src 'self'`; loosening the CSP with a hash was not considered worth it. Card rows reserve the reader's setting, so fewer qualifying events than that still close a gap when the list arrives. Locally the CLS fell to 0.002, 0.031 and 0.055. Design: `docs/superpowers/specs/2026-12-16-layout-reserve-design.md`.

## D-026 · 2026-12-16 · One lockfile-only exception to the quake/ freeze

After the npm alerts in the main workspace were fixed (#155), Dependabot still reported a high and a moderate from `quake/package-lock.json`: ws 8.22.0 (GHSA-37g9-w4hg-h9qr, memory-exhaustion DoS) and qs 6.16.0 (GHSA-6pq8-jhm2-2vcw, DoS), both under jsdom. `quake/` is the frozen prototype and is not deployed. The user chose on 2026-12-16 to allow one exception: `npm update ws qs --package-lock-only` moved them to 8.23.3 and 6.17.2, and only the lockfile changed; no prototype code or `package.json` did. adm-zip (under mapshaper 0.6) stays vulnerable until a mapshaper major bump, which would be a real change to the prototype and is not made. The user rejected dismissing the alerts in GitHub and deleting the lockfile.

## D-027 · 2026-12-21 · The weekly report mirror runs on a schedule, and recreates its branch

The mirror ran only by hand (D-002) and its `feeds` branch was gone from GitHub, so from 2026-11-25 every `volcano_reports` run failed on both the feed (403) and the mirror (404), and the site kept showing the 8 to 14 October report. On 2026-12-21 GVP still served the feed to Chrome on the dev PC. The author chose a Windows scheduled task on the dev PC, every 6 hours, kept free of Windows-only assumptions so it can move to the Mac mini or the Ubuntu NUC. The script now builds its commit with git plumbing on top of the remote's `feeds`, or as a new root commit when the branch is missing, so no worktree or local branch is involved. Backlog item 2 (`docs/backlog-from-writings-2026-12-21.md`).

## D-028 · 2026-12-22 · A range-wide USGS bulletin is listed apart and counted nowhere

HANS lists observatories' range-wide updates beside volcanoes without a GVP number (CVO's "Cascade Range", AVO's "Alaskan Volcanoes"), and the site keyed them as volcanoes. A USGS entry without a GVP number is now a bulletin (`statusKind`, derived, no migration): left out of the status changes, the counts and the cards, and shown as one muted "Range bulletins" line under the cards with its notice link. GeoNet entries without a GVP number stay volcanoes. The user chose on 2026-12-22 the line under the cards over a panel of its own or showing it only in the named volcanoes' panels, and to leave showing the bulletin in those panels for later, since it needs a source for which volcanoes a bulletin covers. Backlog item 5 (`docs/backlog-from-writings-2026-12-21-cascades.md`, retired with this change).

## D-029 · 2026-12-22 · An icon form for the header's buttons, chosen in Settings

The header's buttons took much of the top bar. The user asked on 2026-12-22 for a variant with glyphs in place of words, names in the `v-hint` hints, enabled from Settings, and approved it through a clickable mockup (seven versions): glyph plus a three-letter short name for the reader's own regions (over glyph only), the Field manual next to Help after Marks, one line whenever everything fits and the region tabs on a second line otherwise (the existing `oneline` check), the title never wrapping, and Active Earth as a disk with the Americas (over a sphere with graticule or a tilted axis; an earlier Earth with a seismic trace and volcano, and a line-drawn globe, were rejected). Words stay the default. In the icon form the Field manual's button moves in the DOM, not by CSS order, so the keyboard order matches what is seen. Design: `docs/superpowers/specs/2026-12-22-compact-header-design.md`.

## D-030 · 2026-12-22 · One switch folds the tiles and card bands, and arrivals stand out

The tiles and the live card bands took most of a screen above the map. The user chose on 2026-12-22, from a clickable mockup, one switch for every page (over a fold per band or a strip of chips per band), folding the tiles as well as the card bands into one line of figures, and asked that anything arriving while hidden stand out: the switch takes the accent and counts them, a NEW chip names each (three, then "+N"), and their cards stay outlined after showing until the next hide. "New" compares an item's own time with `summaryHiddenAt`, so it survives reloads and region changes and needs no stored list of seen items; an event that reached the site after the hide but happened before it is missed, feed latency being minutes. Design: `docs/superpowers/specs/2026-12-22-summary-fold-design.md`.
