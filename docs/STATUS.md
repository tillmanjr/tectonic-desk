# Status

Rewritten each session. Keep it short.

- **Where we are:** 2026-12-15, finishing the backlog from the Medium series (`docs/backlog-from-writings.md`). Items 1 to 4 merged (#139, #140, #142). Three branches carry the rest: `feat/fixed-depths` (item 5, D-021), `feat/depth-range-aggregates` (item 7, D-022) and `feat/revision-history` (item 6, D-023: an `event_revisions` table and a Revisions list in the event panel).
- **Live:** tectonicdesk.org, deployed from `release` by PR main → release. Custom regions (#136) are deployed.
- **Open branches:** `feat/fixed-depths` (pushed), `feat/depth-range-aggregates`, `feat/revision-history`. The fixed-depths and revision-history branches each add a migration numbered 0007; whichever merges second regenerates its own (`pnpm db:generate` after reverting its 0007 files), never hand-edits. After both merge, revisions should also track `depth_type`. `map-header-one-line` (c564aa3, pushed, PR not opened): the map header fits one line at 1320 px. About 55 local branches are leftovers from the abandoned deep-dive PR stack (#118) and can be pruned.
- **Backlog from the writings:** every item is on a branch; the file goes once they ship, after telling the writings repo.
- **Next candidates:** a global active-fault source for the near-fault filter (review, D-017); server storage for readers' regions once there is sign-in; Settings default longitude; field overlays at any rotation (client-side reprojection); glossary search (mockup E); more glossary-term placements (legend, charts, refine bars); one retry on a network error in `createSunCache`.
- **Later or maybe:** SSE refresh, WMM contours, Slab2, several saved sections, finer relief, hillshade, NAMAG 1 km, SUVI, SWPC 24-hour replays, Enlil, DONKI, a modelled ShakeMap fallback, F10.7, sunspots and the 27-day outlook on the page.
- **Parked:** Pin and Probe (pin one selection, probe the other dataset; not the map Pin, which shipped). Don't recommend it until the user brings a use case.
- **Follow-ups:** drop the pnpm overrides (undici, fast-uri, glob, minimatch) once their upstream parents move; the outcome of the email to gvp@si.edu about allowing the agent.
