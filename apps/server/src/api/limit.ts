/**
 * Runs at most `max` jobs at once; the rest wait their turn in order. A finished
 * job hands its slot straight to the next waiter, so a newcomer cannot slip in
 * between and exceed the cap.
 */
export function createLimiter(max: number): <T>(job: () => Promise<T>) => Promise<T> {
  let active = 0;
  const waiting: (() => void)[] = [];
  return async <T>(job: () => Promise<T>): Promise<T> => {
    if (active >= max) await new Promise<void>((resolve) => waiting.push(resolve));
    else active += 1;
    try {
      return await job();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active -= 1;
    }
  };
}
