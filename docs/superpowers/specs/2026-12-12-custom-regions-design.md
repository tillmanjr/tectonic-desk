# Custom regions

Date: 2026-12-12. Status: scenarios agreed; mockup next (branch `feat/custom-regions`).

## Why

The two presets (Global, West Coast US) don't fit a reader following one subduction zone, rift or
volcanic arc. A custom region is a box with its own content, magnitude floor and window, and
optionally a chosen set of faults or volcanoes.

## Decisions

- **Definition**: name (Unicode, may repeat), bounds W/S/E/N, content (everything, earthquakes or
  volcanoes), magnitude floor and window (default M2.5+ · 30 d; the live feed is M2.5+ worldwide).
  Ids are stable and prefixed `my-`, so they never collide with a preset or a future server region.
- **Bounds**: drag a box on the map, or type and edit lon/lat in the form, when creating and when
  editing; each updates the other. Boxes may cross the antimeridian (W > E); the server query is
  split in two and merged.
- **Storage**: this browser only (`localStorage`, like Marks), with export and import that merge by
  id and ask on conflict. The form says plainly that regions are saved on this device only. Server
  storage waits for auth.
- **Placement**: tabs after the presets, marked as the reader's own, with **+** to create. Two sit
  inline: pinned ones first (the reader pins or unpins; at most two), then the most recently used.
  The rest go in a **More** menu; one picked from there shows as a temporary extra tab while active.
  Editing is a ✎ on the active custom tab.
- **Map drag**: while the region form is open a drag on the map draws the box; otherwise it pans.
- **Pages**: an earthquakes-only region appears on Earthquakes and Active Earth; a volcanoes-only
  one on Volcanoes and Active Earth; everything, everywhere. A route to a hidden or unknown custom
  region goes to Global with a notice.
- **Faults**: where the box overlaps the West Coast fault data, the reader can keep all earthquakes
  or restrict them to within a distance (default 10 km) of chosen faults, picked by name from those
  that intersect the box. Distance is from the epicentre to the surface trace and ignores dip, so
  deeper events on dipping faults can fall outside; the manual says so. Elsewhere there's no picker.
  A global fault source is a later review.
- **Volcanoes**: all, or a searchable checklist of the Holocene volcanoes in the box. Picks left
  outside after the box shrinks are kept, flagged and not shown.
- **Map**: conic conformal fitted to the box up to 60° on its longest side, Natural Earth centred on
  the box beyond that; the box outline drawn faintly. Basemap from a new Natural Earth 50 m
  generated file (credited), with the West Coast files where they cover. No field overlays (the
  Field select is disabled with a hint) and no centre control.
- **Derived views**: the stats strip, table, charts, section profile and replay use the
  fault-filtered set; the refine bar narrows from the region's floor and window.
- **Marks** stay region-agnostic.

## Scenarios

Agreed in conversation on 2026-12-12 (batches 1 and 2, numbered 1–33, plus pinning); they become
the acceptance tests, each named with its number. Mockup approved the same day:
https://claude.ai/artifact/FkikwnKgSPr5n3XLTx8GiE. Target rung: verified-local.
