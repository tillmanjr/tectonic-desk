import type { FaultFeature } from "./faults.js";

/** Kilometres per degree of latitude (mean Earth radius 6371 km). */
const KM_PER_DEG = 111.195;

/**
 * Epicentral distance in km from a point to the nearest point of any of the traces. Measured on
 * a local equirectangular plane around the point, which is well inside a percent at the tens of
 * kilometres this is used for. It is distance to the mapped surface trace; dip is ignored.
 */
export function kmToTrace(lon: number, lat: number, traces: readonly FaultFeature[]): number {
  const kx = KM_PER_DEG * Math.cos((lat * Math.PI) / 180);
  const x = (lonB: number): number => (((lonB - lon + 540) % 360) - 180) * kx;
  const y = (latB: number): number => (latB - lat) * KM_PER_DEG;
  let best = Infinity;
  for (const f of traces) {
    for (const line of f.geometry.coordinates) {
      let prev: [number, number] | null = null;
      for (const p of line) {
        const here: [number, number] = [x(Number(p[0])), y(Number(p[1]))];
        if (prev !== null) best = Math.min(best, toSegment(prev, here));
        prev = here;
      }
    }
  }
  return best;
}

/** Distance from the origin to the segment a–b, on the plane. */
function toSegment([ax, ay]: [number, number], [bx, by]: [number, number]): number {
  const vx = bx - ax;
  const vy = by - ay;
  const len2 = vx * vx + vy * vy;
  // Project the origin onto the segment and clamp to its ends.
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * vx + ay * vy) / len2));
  return Math.hypot(ax + t * vx, ay + t * vy);
}

/** A test for epicentres within `km` of the chosen traces. */
export const nearFaults =
  (traces: readonly FaultFeature[], km: number) =>
  (lon: number, lat: number): boolean =>
    kmToTrace(lon, lat, traces) <= km;
