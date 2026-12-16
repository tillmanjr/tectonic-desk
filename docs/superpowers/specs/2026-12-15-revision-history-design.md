---
status: current
covers:
  - apps/server/src/repositories/events.ts
  - apps/server/src/repositories/revisions.ts
  - apps/server/src/routes/events.ts
  - apps/web/src/components/EventRevisions.vue
  - apps/web/src/lib/revisions.ts
---

# Revision history

Date: 2026-12-15. Backlog item 6 from the Medium series. Decision D-023.

## Problem

A revision overwrote the event row, so the earlier magnitude, depth and review status were lost. Article 1 ends on this: the store is pencil, not ink, and "the ink is still owed".

## Decisions (the user's, 2026-12-15)

- **Fields:** origin and size. Magnitude and magnitude type, depth, epicentre, origin time, review status. Not place names, felt counts, PAGER, significance or the tsunami flag, which change with every DYFI report and say nothing about how the solution settled. The depth type joins once fixed depths (D-021) is on main.
- **Sources:** all of them, kept forever. The feeds, the detail pass, manual backfills and the scheduled re-read, each row labelled. A catalog reload's bulk revisions are the history most worth keeping.
- **Display:** a collapsed "Revisions (n)" row in the event panel, oldest first, with ComCat's time for each. Nothing on the map.
- **Merges:** when ComCat re-keys event `a` as `b` (which lists `a` as an alias), `a`'s revisions move to `b`, and the merge itself is listed: "merged from a", with `a`'s last values.

## Mechanism

- `event_revisions` holds the values an update replaced: the tracked fields of the row before the update, its `updated` stamp, the stamp that superseded it, the source and when we saw it. A merge row also names the id merged away.
- `upsertEvents` takes a source. Inside its transaction it reads the tracked fields of the rows it is about to update, upserts, and writes a revision for each row it updated whose tracked fields changed. A skipped row (same or older `updated`, #139) writes nothing.
- The event detail (`GET /api/events/:id`) carries `revisions`, oldest first. The panel computes each line by comparing a revision with the next state (the next revision, or the event as it stands).
- History starts at deploy. Events revised before then have none.
- **After the independent review.** Each row records its `lineage`, the id the values belonged to, which a merge never moves. The panel diffs a revision only against the next one of the same lineage, so when both copies of a duplicate already had histories, they do not interleave. The merge line gives the merged-away event's last values, not a diff. `upsertEvents` sorts its batch by id and locks rows `FOR UPDATE` in id order, so the scheduler's concurrent lanes take locks in the same order. It retries once when Postgres aborts it to break a deadlock (`db/deadlock.ts`). The panel treats a missing `revisions`, from a response cached before deploy, as none.
- **Depth type (2026-12-16, D-024).** Each row also keeps the depth type the event had, as a snapshot; a change of type alone writes no revision. The panel notes a kept depth as fixed or probably fixed by the D-021 rule. Scenarios T1 to T7 in `apps/server/test/repositories/revisions.test.ts` and `apps/web/test/acceptance/revisions.test.ts`.
- **Known gap.** Suppose two lanes see a new event at once: one inserts and commits between the other's pre-image read and its insert. The second then updates the row without a pre-image, and the first version's values go unrecorded. The window is narrow. Closing it needs an `AFTER UPDATE` trigger on `events`, which would also cover any writer outside `upsertEvents`.

## Scenarios

| #   | Given                                                                 | When                                           | Then                                                                                                                                          |
| --- | --------------------------------------------------------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | an event stored at mb 4.9, `updated` T                                | the feed brings it at Mww 5.1, `updated` T+1   | one revision keeps mb 4.9 with stamps T and T+1, source `feed`; the event reads Mww 5.1                                                       |
| R2  | a stored event                                                        | a newer revision changes only untracked fields | no revision                                                                                                                                   |
| R3  | a stored event                                                        | the same `updated` arrives                     | nothing                                                                                                                                       |
| R4  | an event revised twice (magnitude, then depth and status)             | its panel opens                                | a collapsed "Revisions (2)"; opened, oldest first with ComCat's times: "mb 4.9 → mww 5.1", then "depth 10.0 → 12.4 km · automatic → reviewed" |
| R5  | an event not revised since deploy                                     | its panel opens                                | no Revisions row                                                                                                                              |
| R6  | the detail pass, a backfill or the scheduled re-read revises an event | the pass runs                                  | the revision's source is `detail`, `backfill` or `reread`                                                                                     |
| R7  | event `a` with revisions                                              | ComCat re-keys it as `b`, which lists `a`      | `a`'s revisions move to `b`, and `b` lists "merged from a"                                                                                    |
