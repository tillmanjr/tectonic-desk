/** Postgres' code for a transaction it aborted to break a deadlock. */
const DEADLOCK = "40P01";

const codeOf = (v: unknown): unknown =>
  typeof v === "object" && v !== null && "code" in v ? v.code : undefined;

/** True for a deadlock, whether the driver's error arrives directly or as drizzle's `cause`. */
export function isDeadlock(err: unknown): boolean {
  if (codeOf(err) === DEADLOCK) return true;
  return err instanceof Error && codeOf(err.cause) === DEADLOCK;
}

/**
 * Runs a transaction, and once more if Postgres aborted it to break a
 * deadlock: the scheduler's lanes upsert overlapping events concurrently.
 */
export async function retryOnDeadlock<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    if (!isDeadlock(err)) throw err;
    return run();
  }
}
