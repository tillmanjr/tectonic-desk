# Status

Rewritten each session. Keep it short.

- **Where we are:** 2026-12-17. The backlog from the Medium series is done: items 1 to 7 in #139, #140, #142, #143, #145 and #146 (D-019 to D-023), and the depth type in the revision history in #148 (D-024). The map header fits one line at 1320 px (#150). Migrations 0007 (depth type), 0008 (event revisions) and 0009 (revision depth type) deploy with them. After the deploy, the re-read works through the deep past at about six windows an hour for roughly five days, and revision history starts empty.
- **Live:** tectonicdesk.org, deployed from `release` by PR main → release. Main through #153 is deployed (2026-12-16). #155 and #157 cleared the Dependabot alerts (dev tooling and the `quake/` lockfile, D-026 for that one exception to its freeze) and change nothing that ships.
- **Layout:** pages reserve their layout before data and paint a shell before the bundle (#153, D-025); production layout shift fell from 0.95–1.00 to 0.002–0.065 on desktop. iPad sizes are not yet measured.
- **Open branches:** none besides `release`; the local `feeds` branch was deleted on the user's word (its commit was aad953c).
- **Backlog from the writings:** shipped and checked by eye on production (item 7 on a raised window, revision lines); the writings repo has the per-article changes in its `app-changes-2026-12.md`, and the backlog file is retired. Still unconfirmed: a revision line with a depth note on production (none existed yet on 2026-12-16), and the iPad (hollow markers by touch, layout shift at iPad sizes).
- **Next candidates:** a global active-fault source for the near-fault filter (review, D-017); server storage for readers' regions once there is sign-in; Settings default longitude; field overlays at any rotation (client-side reprojection); glossary search (mockup E); more glossary-term placements (legend, charts, refine bars); one retry on a network error in `createSunCache`.
- **Later or maybe:** SSE refresh, WMM contours, Slab2, several saved sections, finer relief, hillshade, NAMAG 1 km, SUVI, SWPC 24-hour replays, Enlil, DONKI, a modelled ShakeMap fallback, F10.7, sunspots and the 27-day outlook on the page.
- **Parked:** Pin and Probe (pin one selection, probe the other dataset; not the map Pin, which shipped). Don't recommend it until the user brings a use case.
- **Follow-ups:** drop the pnpm overrides (undici, fast-uri, glob, minimatch, and since 2026-12-16 cross-spawn and semver for the Dependabot alerts) once their upstream parents move; the outcome of the email to gvp@si.edu about allowing the agent.
