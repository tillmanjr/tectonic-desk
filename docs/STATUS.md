# Status

Rewritten each session. Keep it short.

- **Where we are:** 2026-12-16, working the backlog from the Medium series (`docs/backlog-from-writings.md`). Items 1 to 5 merged (#139, #140, #142, #143); after the deploy, the re-read works through the deep past at about six windows an hour for roughly five days. Item 7 is on `feat/depth-range-aggregates` (D-022): a loaded window's summary, grid and list honour the depth range. Item 6 is on `feat/revision-history` (D-023, migration 0008): each update's replaced origin and size are kept and listed in the panel.
- **Live:** tectonicdesk.org, deployed from `release` by PR main → release. Custom regions (#136) are deployed.
- **Open branches:** `feat/depth-range-aggregates`, `feat/revision-history` (PRs open). `map-header-one-line` (c564aa3, pushed, PR not opened): the map header fits one line at 1320 px. About 55 local branches are leftovers from the abandoned deep-dive PR stack (#118) and can be pruned.
- **Backlog from the writings:** all seven items are merged or on a branch. Once both branches merge: track the depth type in the revision history, tell the writings repo, and remove the backlog file.
- **Next candidates:** a global active-fault source for the near-fault filter (review, D-017); server storage for readers' regions once there is sign-in; Settings default longitude; field overlays at any rotation (client-side reprojection); glossary search (mockup E); more glossary-term placements (legend, charts, refine bars); one retry on a network error in `createSunCache`.
- **Later or maybe:** SSE refresh, WMM contours, Slab2, several saved sections, finer relief, hillshade, NAMAG 1 km, SUVI, SWPC 24-hour replays, Enlil, DONKI, a modelled ShakeMap fallback, F10.7, sunspots and the 27-day outlook on the page.
- **Parked:** Pin and Probe (pin one selection, probe the other dataset; not the map Pin, which shipped). Don't recommend it until the user brings a use case.
- **Follow-ups:** drop the pnpm overrides (undici, fast-uri, glob, minimatch) once their upstream parents move; the outcome of the email to gvp@si.edu about allowing the agent.
