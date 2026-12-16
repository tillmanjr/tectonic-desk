---
status: current
covers:
  - apps/server/src/ingest/**
  - apps/server/src/api/**
  - apps/server/src/routes/**
  - apps/server/src/repositories/**
  - apps/server/src/usgs/**
  - apps/server/src/volcano/**
  - apps/server/src/geo/**
  - apps/server/src/app.ts
---

# Server: ingest and API

Paths are relative to `apps/server` unless they start at the repo root. Space weather is in [space-weather.md](space-weather.md), relief and ShakeMap in [map.md](map.md).

## Ingest

- Runs inside the server behind `INGEST_ENABLED` (default true). Set it to `false` for a second API instance or when running against the dev DB without polling.
- Ingest code takes an `IngestContext { db, usgs, log, now }`; tests inject a stub USGS client (`test/support/usgs-stub.ts`) and a fixed clock.
- USGS feed properties are numbers; product properties are strings. Parsers live in `apps/server/src/usgs/parse.ts`. Fixtures under `apps/server/test/fixtures/usgs` are trimmed real responses from 2026-10-13.
- Mechanism conventions from `quake/CLAUDE.md` still apply: percent-double-couple stored as a fraction, planes reconstructed from T and P axes when absent and flagged `planes_reconstructed`.
- Backfill: `ingest/backfill.ts` walks `windowsBetween(from, to)` (`ingest/windows.ts`: UTC calendar months from 1970, years before; never clipped) newest first, skips windows `windowCovered` in `catalog_windows`, and records a window only when it ended `SETTLE_DAYS` (30) before the run. Page requests go through `withRetry` (`ingest/retry.ts`, 429/5xx/network, 5 attempts doubling from 5 s) and an injectable `sleep`. `upsertEvents` rewrites a row only when the incoming `updated` is strictly newer (an equal stamp counts as skipped), deletes rows named in an incoming event's `ids` aliases (`merged`) and bumps `last_seen` at most hourly. The detail pass marks both the candidate id and the id the detail answered with, using the later of the detail's and the stored `updated`, because ComCat's stamp can move backwards (D-019). Feed and backfill runs write their own merges plus their detail pass's to `ingest_runs.events_merged` (`eventsMerged` in `/api/runs`); it is null on runs from before it was recorded, not 0. A failed run writes 0 for every counter, merges included, even when some of its work committed; a detail-pass merge counts only once its transaction commits. CLI flags are parsed by the pure `ingest/cli-args.ts`.
- Depth type (D-021): `events.depth_type` is null until a detail document is read, then the origin's `depth-type` normalised, or `none` (`NO_DEPTH_TYPE`) when ComCat gives none. `originDepth` in `usgs/parse.ts` takes the live (not DELETE) origin at the event's depth, else the most preferred, then latest. `storeDepthType` writes only to rows still at the depth the detail describes and skips an unchanged value. The detail pass stores it. `GET /api/events/:id/depth-type` answers the stored value. Otherwise it reads the detail document through `app.usgs` (`buildApp({ usgs })`), once per event at a time (single-flight) and at most two at once (`createLimiter`, `api/limit.ts`), and answers null when that detail describes another depth. It answers 404 for an event the store lacks, before any USGS call, and for ComCat's 404, 409 and 400, and 502 when ComCat fails. The upsert clears the type when a revision moves the depth.
- Revision history (D-023): `upsertEvents(db, batch, source)` reads the tracked fields (time, epicentre, depth, magnitude and type, status) and the depth type of the rows it is about to update `FOR UPDATE` in its transaction, and writes an `event_revisions` row holding the old values for each updated row whose tracked fields changed (the depth type is kept but not compared, D-024), with ComCat's stamps before and after and the source (`feed`, `detail`, `backfill`, `reread`; `LoadSettings.source` labels a window load). A merge moves the alias's revisions to the survivor and adds a row naming it (`merged_from`). `lineage` keeps the id the values belonged to through merges, and the panel diffs within a lineage. The batch is sorted by id and the pre-image locked in id order; `retryOnDeadlock` (`db/deadlock.ts`) runs the transaction once more after a 40P01. No foreign key: the history outlives the row. `listRevisions` (`repositories/revisions.ts`) feeds `revisions` in `GET /api/events/:id`, oldest first. Design: `docs/superpowers/specs/2026-12-15-revision-history-design.md`.
- Scheduled re-read: `ingest/reread.ts` (`rereadCatalog`, job `backfill_reread` every `BACKFILL_REREAD_INTERVAL_MS`, off with `BACKFILL_SCHEDULE_ENABLED=false`). Tiers by `TIER_INTERVAL_MS`: unsettled daily, frozen windows that ended within 3 years weekly, older every 30 days; at most `maxWindows` (6) frozen windows a pass, stalest `completed_at` first. Due-ness comes from `catalog_windows.completed_at` and, for the unsettled tier, from the ledger (`unsettledReadSince`, the run detail's `unsettled` list), so restarts don't disturb it. Only live ranges (newest frozen window ended within a year) get the unsettled tier, which catches them up to now and freezes settled windows. Each window counts stored events of its range that ComCat no longer returned (`idsInWindow`, detail `missing` with five sample ids) and deletes nothing. A pass with nothing due records no run. Design: `docs/superpowers/specs/2026-12-15-scheduled-reread-design.md`.

## API

- Response types live in `packages/shared/src/api.ts`, derived from the domain types through `Json<T>` (dates become ISO strings). Add a field to the domain type and the DTO follows; never hand-copy a DTO.
- `raw` never leaves the server except as `usgs` on `GET /api/events/:id`.
- Volcanoes: `src/geo/gvp.ts` builds the reference files from GVP's WFS (`geo:volcanoes`); `src/volcano/{schema,client,parse}.ts` read USGS HANS, GeoNet and the weekly-report RSS without merging agency scales; `repositories/volcano-status.ts` stores one row per status change and treats a volcano's first row as a baseline, not a change; `ingest/volcanoes.ts` runs as extra scheduler jobs (`jobs` option, own lanes) and fills elevated USGS rows' `synopsis` from the HANS notice text (`noticeSynopsis`, one fetch per notice). Routes in `routes/volcanoes.ts`. The weekly report feed (volcano.si.edu) refuses non-browser clients: `fetchWeeklyReport` tries the feed, then the `feeds` branch copy that `pnpm feeds:mirror` (`scripts/weekly-report-mirror.js`, local Chrome, a residential address) refreshes (`WEEKLY_REPORT_MIRROR_URL`); datacenter addresses are refused even in a browser; items name the volcano in the guid (`#vn_<number>`) and the kind of report in the title.
- Route handlers throw `HttpError` (`badRequest(issues)`, `notFound()`); the app-level handler renders `{ error, issues? }`. Query parsing goes through `parseOrThrow` in `src/api/schemas.ts`.
- Every successful response sets `Cache-Control` via `cacheFor(reply, seconds)`.
- Aggregates (`/api/events/count|summary|grid`) and `/api/catalog/coverage` take the list filters through `parseEventsFilter` (a strict object, so `limit` is a 400 there), including the inclusive depth bounds `minDepth`/`maxDepth` (an event without a depth fails either; an inverted range is a 400); `summarizeEvents` and `gridEvents` group by ordinal (`group by 1`) so parameterised expressions match.
- `@fastify/rate-limit` runs globally (`RATE_LIMIT_MAX` per `RATE_LIMIT_WINDOW_MS`, 0 disables) and answers in the `{ error }` shape; `TRUST_PROXY` makes it key on X-Forwarded-For behind nginx, which also carries a `limit_req` zone in `deploy/nginx.conf`. Tests pass small limits through `buildApp`.
- `buildApp({ db, now, geoDir })`: inject `now` in tests for deterministic default windows and stamps.
- Geo files under `apps/server/data/geo` are copies of the prototype's; regenerate, never edit.
- nginx serves the built `apps/web` and proxies `/api`; the server has no CORS, static, or compression plugins.
