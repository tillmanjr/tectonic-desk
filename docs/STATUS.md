# Status

Rewritten each session. Keep it short.

- **Where we are:** 2026-12-15, working the backlog from the Medium series (`docs/backlog-from-writings.md`). `feat/ledger-merges` fixes item 3: feed and backfill runs write the events they merge away to `ingest_runs.events_merged` (migration 0006, an added nullable column), returned by `/api/runs` as `eventsMerged`. Items 1, 2 and the ShakeMap comment are on `fix/ingest-ledger`.
- **Live:** tectonicdesk.org, deployed from `release` by PR main → release. Custom regions (#136) are deployed.
- **Open branches:** `fix/ingest-ledger`, `feat/ledger-merges` (both from main, independent). `map-header-one-line` (c564aa3, pushed, PR not opened): the map header fits one line at 1320 px. About 55 local branches are leftovers from the abandoned deep-dive PR stack (#118) and can be pruned.
- **Backlog from the writings:** items 4 to 7 remain: a scheduled tiered backfill, fixed depths, revision history, and the depth range in the summary and grid queries (plus items 1 and 2 until `fix/ingest-ledger` merges).
- **Next candidates:** a global active-fault source for the near-fault filter (review, D-017); server storage for readers' regions once there is sign-in; Settings default longitude; field overlays at any rotation (client-side reprojection); glossary search (mockup E); more glossary-term placements (legend, charts, refine bars); one retry on a network error in `createSunCache`.
- **Later or maybe:** SSE refresh, WMM contours, Slab2, several saved sections, finer relief, hillshade, NAMAG 1 km, SUVI, SWPC 24-hour replays, Enlil, DONKI, a modelled ShakeMap fallback, F10.7, sunspots and the 27-day outlook on the page.
- **Parked:** Pin and Probe (pin one selection, probe the other dataset; not the map Pin, which shipped). Don't recommend it until the user brings a use case.
- **Follow-ups:** drop the pnpm overrides (undici, fast-uri, glob, minimatch) once their upstream parents move; the outcome of the email to gvp@si.edu about allowing the agent.
