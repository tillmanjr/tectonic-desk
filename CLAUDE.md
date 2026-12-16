# Tectonic Desk

Earth-sciences dashboard (earthquakes, volcanoes, space weather) for a reader with formal geology training. Write copy and drill-down depth for a peer, not a novice.

## Rules

- `quake/` is the frozen prototype: never modify it. Its `CLAUDE.md` holds the verified focal-mechanism conventions and USGS endpoint notes.
- Coverage is 100% on `apps/server/src`, `packages/shared/src` and `apps/web/src` (entry points excluded). Add a test; never lower a threshold.
- Never hand-edit generated files (migrations, `apps/server/data/geo`, `apps/web/public/fields/`). Change the source and regenerate. _Why: the next regeneration silently drops hand edits._
- No `as` casts to silence nullability and no `!` assertions; restructure instead.
- API response types derive from the domain types through `Json<T>`; never hand-copy a DTO.
- Never reformat the byte-exact GFZ and Kyoto fixtures ([testing](docs/testing.md)).
- No native tooltips anywhere in a component (`title`, svg `<title>`); use `v-hint`. A test enforces it.
- The iPad is the primary device: touch first. Prefer small corner controls to crowding the map toolbar.
- Credit every external data source in both the site footer and the README.
- Prettier checks `docs/` too. Where it would split an inline code span, reword the sentence. _Why: a doc failing prettier once broke a deploy._

## Docs

- [Status](docs/STATUS.md), [decisions](docs/decisions.md), [operations](docs/operations.md) (ask before any SSH), [testing](docs/testing.md).
- Area specs: [conventions and commands](docs/areas/conventions.md), [server](docs/areas/server.md), [web shell](docs/areas/web.md), [map and tools](docs/areas/map.md), [marks](docs/areas/marks.md), [space weather](docs/areas/space-weather.md), [tours and manual](docs/areas/tours-and-manual.md). Rewrite the area spec in the same change as the code.
- Feature designs, dated: `docs/superpowers/specs/`.
