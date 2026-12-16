# Status

Rewritten each session. Keep it short.

- **Where we are:** resumed 2026-12-12 with readers' own regions (design `docs/superpowers/specs/2026-12-12-custom-regions-design.md`, D-017), built on `feat/custom-regions` and verified locally with a mouse; real touch on the iPad and the volcano picker in a live instance are still to check by eye.
- **Live:** tectonicdesk.org, deployed from `release` by PR main → release. Last merged PR: #134.
- **Open branches:** `feat/custom-regions` (pushed, PR not opened). `map-header-one-line` (c564aa3, pushed, PR not opened): the map header fits one line at 1320 px. About 55 local branches are leftovers from the abandoned deep-dive PR stack (#118) and can be pruned.
- **Backlog from the writings:** `docs/backlog-from-writings.md`, seven items found while writing the Medium series (ingest rewrites, a detail fetched every run, merges in the ledger, a scheduled tiered backfill, fixed depths, revision history, small fixes).
- **Next candidates:** a global active-fault source for the near-fault filter (review, D-017); server storage for readers' regions once there is sign-in; Settings default longitude; field overlays at any rotation (client-side reprojection); glossary search (mockup E); more glossary-term placements (legend, charts, refine bars); one retry on a network error in `createSunCache`.
- **Later or maybe:** SSE refresh, WMM contours, Slab2, several saved sections, finer relief, hillshade, NAMAG 1 km, SUVI, SWPC 24-hour replays, Enlil, DONKI, a modelled ShakeMap fallback, F10.7, sunspots and the 27-day outlook on the page.
- **Parked:** Pin and Probe (pin one selection, probe the other dataset; not the map Pin, which shipped). Don't recommend it until the user brings a use case.
- **Follow-ups:** drop the pnpm overrides (undici, fast-uri, glob, minimatch) once their upstream parents move; the outcome of the email to gvp@si.edu about allowing the agent.
