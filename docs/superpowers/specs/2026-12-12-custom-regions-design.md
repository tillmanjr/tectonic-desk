# Custom regions

Date: 2026-12-12. Status: built (branch `feat/custom-regions`); see D-017.

## Why

The two presets (Global, West Coast US) don't fit a reader following one subduction zone, rift or
volcanic arc. A custom region is a box with its own content, magnitude floor and window, and
optionally a chosen set of faults or volcanoes.

## Decisions

- **Labs**: behind Settings → Labs → Custom regions, off by default; while off, saved regions
  are kept but hidden, and a link to one opens Global with a notice (D-018).
- **Definition**: name (Unicode, may repeat), bounds W/S/E/N, content (everything, earthquakes or
  volcanoes), magnitude floor and window (default M2.5+ · 30 d; the live feed is M2.5+ worldwide).
  Ids are stable and prefixed `my-`, so they never collide with a preset or a future server region.
- **Bounds**: drag a box on the map, or type and edit lon/lat in the form, when creating and when
  editing; each updates the other. Boxes may cross the antimeridian (W > E); the server's event
  query already wraps such a box, so one request serves it. A new region from the global view
  starts as a 20° box on the map's centre meridian, where the open form leaves it in view.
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
- **Window**: a custom region's window is the Refine bar's default range, so the map, table and
  charts open on it; the presets keep the 30-day default (D-017).
- **Faults**: where the box overlaps the West Coast fault data, the reader can keep all earthquakes
  or restrict them to within a distance (default 10 km) of chosen fault sections, listed once per
  section (the file splits a section by age and certainty class) from those that reach into the
  box. Distance is from the epicentre to the surface trace and ignores dip, so deeper events on
  dipping faults can fall outside; the manual says so. Elsewhere there's no picker. A global fault
  source is a later review.
- **Volcanoes**: all, or a searchable checklist of the Holocene volcanoes in the box. Picks left
  outside after the box shrinks are kept, flagged and not shown.
- **Map**: conic conformal fitted to the box up to 60° on its longest side, Natural Earth centred on
  the box beyond that; the box outline drawn faintly. Basemap: the Natural Earth 50 m world file the
  global view already loads (world-atlas, already credited), with the West Coast state lines where
  they cover. No field overlays (the Field select is disabled with a hint) and no centre control.
- **Derived views**: the stats strip (which names the filter), table, charts, section profile and
  replay use the fault-filtered set; the refine bar narrows from the region's floor and window.
- **Marks** stay region-agnostic; a mark made outside the West Coast view gets the world thumbnail.
- **Pins**: each of the reader's regions has its own map pin, apart from the presets' (the user's
  choice, 2026-12-12).

## Scenarios

Agreed in conversation on 2026-12-12 (batches 1 and 2, numbered 1–33, plus pinning). Tests name
the scenario they cover: most are in `apps/web/test/acceptance/custom-regions.test.ts`; #17, #19,
#21, #22, #29, #32 and #2's drag are in the lib and component tests. #26 (the tools behave as on
the West Coast) and #33 (credits) needed no change: the tools are the same code, and no new
source was added. #25 reads `GET /api/catalog/coverage`: a custom region's status line names the
start of the newest unbroken run of backfill spans covering its box at its floor when the window
reaches before it, and says so when nothing covers the floor (the presets say nothing yet).
Mockup approved the same day: https://claude.ai/artifact/FkikwnKgSPr5n3XLTx8GiE. Target rung:
verified-local.
