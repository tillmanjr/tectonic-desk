import type { VolcanoStatus } from "@tectonic/shared";
import { and, desc, eq, getTableColumns, gte, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { volcanoStatus, type VolcanoStatusRow } from "../db/schema.js";

/** A status row with the start of its unbroken run at the same level and colour. */
export type TimedStatusRow = VolcanoStatusRow & { levelSince: Date };

/**
 * The first observation after the volcano's last earlier row at a different level or colour
 * (or its first row ever): when the row's level and colour began.
 */
// Spelled out: in a select list drizzle leaves columns unqualified, which inside these subqueries
// would name the subquery's own rows.
const o = sql.raw(`"volcano_status"`);
const levelSince =
  sql<Date>`(select min(q.observed_at) from volcano_status q where q.source = ${o}.source and q.key = ${o}.key and (q.observed_at, q.id) <= (${o}.observed_at, ${o}.id) and (q.observed_at, q.id) > coalesce((select row(d.observed_at, d.id) from volcano_status d where d.source = ${o}.source and d.key = ${o}.key and (d.observed_at, d.id) < (${o}.observed_at, ${o}.id) and (d.level is distinct from ${o}.level or d.color is distinct from ${o}.color) order by d.observed_at desc, d.id desc limit 1), row('-infinity'::timestamptz, 0)))`.mapWith(
    (v: string | Date) => new Date(v),
  );
const timed = { ...getTableColumns(volcanoStatus), levelSince };

/** The newest row per (source, key): the current state of every monitored volcano. */
export async function latestStatuses(db: Db): Promise<TimedStatusRow[]> {
  return db
    .selectDistinctOn([volcanoStatus.source, volcanoStatus.key], timed)
    .from(volcanoStatus)
    .orderBy(
      volcanoStatus.source,
      volcanoStatus.key,
      desc(volcanoStatus.observedAt),
      desc(volcanoStatus.id),
    );
}

const stamp = (d: Date | null): number | null => (d === null ? null : d.getTime());

const same = (prev: VolcanoStatusRow, next: VolcanoStatus): boolean =>
  prev.level === next.level &&
  prev.color === next.color &&
  stamp(prev.noticeAt) === stamp(next.noticeAt);

/** Inserts one row per volcano whose level, colour or notice time differs from its latest row. */
export async function recordStatuses(
  db: Db,
  statuses: VolcanoStatus[],
): Promise<{ inserted: number }> {
  const latest = new Map<string, VolcanoStatusRow>();
  for (const row of await latestStatuses(db)) latest.set(`${row.source}:${row.key}`, row);
  const changed = statuses.filter((s) => {
    const prev = latest.get(`${s.source}:${s.key}`);
    return prev === undefined || !same(prev, s);
  });
  if (changed.length > 0) await db.insert(volcanoStatus).values(changed);
  return { inserted: changed.length };
}

/**
 * Rows observed at or after `since` whose level or colour differs from the
 * volcano's row before them, newest first. The first observation of a volcano
 * is a baseline, and a notice reissued at the same level and colour is kept
 * for its synopsis but is not a change.
 */
export async function statusChanges(db: Db, since: Date): Promise<TimedStatusRow[]> {
  return db
    .select(timed)
    .from(volcanoStatus)
    .where(
      and(
        gte(volcanoStatus.observedAt, since),
        // A range-wide bulletin (statusKind) is never a volcano's change.
        sql`not (${volcanoStatus.source} = 'usgs' and ${volcanoStatus.number} is null)`,
        sql`exists (select 1 from (select p.level, p.color from ${volcanoStatus} p where p.source = ${volcanoStatus.source} and p.key = ${volcanoStatus.key} and (p.observed_at, p.id) < (${volcanoStatus.observedAt}, ${volcanoStatus.id}) order by p.observed_at desc, p.id desc limit 1) prev where prev.level is distinct from ${volcanoStatus.level} or prev.color is distinct from ${volcanoStatus.color})`,
      ),
    )
    .orderBy(desc(volcanoStatus.observedAt), desc(volcanoStatus.id));
}

/** Every row for one GVP number, newest first. */
export async function statusHistory(db: Db, number: number): Promise<TimedStatusRow[]> {
  return db
    .select(timed)
    .from(volcanoStatus)
    .where(eq(volcanoStatus.number, number))
    .orderBy(desc(volcanoStatus.observedAt), desc(volcanoStatus.id));
}
