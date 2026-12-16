import { lonSpan, type BBox } from "@tectonic/shared";
import type { GeoProjection } from "d3-geo";

export type Corner = "nw" | "ne" | "sw" | "se";

const r1 = (v: number): number => Math.round(v * 10) / 10;

/**
 * The box spanned by a drag from `a` to `b`. West is whichever point lies further left on the
 * map, so a drag across 180° on a Pacific-centred map gives a box that crosses it.
 */
export function boxFromPoints(
  projection: GeoProjection,
  a: [number, number],
  b: [number, number],
): BBox {
  const pa = projection(a);
  const pb = projection(b);
  const aWest = pa !== null && pb !== null ? pa[0] <= pb[0] : a[0] <= b[0];
  const [w, e] = aWest ? [a, b] : [b, a];
  return {
    minLon: r1(w[0]),
    minLat: r1(Math.min(a[1], b[1])),
    maxLon: r1(e[0]),
    maxLat: r1(Math.max(a[1], b[1])),
  };
}

/** The box with one corner moved to `ll`; south and north swap if the corner crosses over. */
export function moveCorner(b: BBox, corner: Corner, ll: [number, number]): BBox {
  const lon = r1(ll[0]);
  const lat = r1(ll[1]);
  const next: BBox = {
    ...b,
    ...(corner.endsWith("w") ? { minLon: lon } : { maxLon: lon }),
    ...(corner.startsWith("s") ? { minLat: lat } : { maxLat: lat }),
  };
  return next.minLat <= next.maxLat ? next : { ...next, minLat: next.maxLat, maxLat: next.minLat };
}

/**
 * A closed ring along the box's edges, for drawing it curved as projected. Clockwise as seen on a
 * map (up the west edge, along the north), as d3 reads an exterior ring; the other way round it
 * would fill the whole sphere except the box.
 */
export function boxRing(b: BBox, steps = 16): [number, number][] {
  const w = b.minLon;
  const e = w + lonSpan(b);
  const lonAt = (i: number): number => w + ((e - w) * i) / steps;
  const latAt = (i: number): number => b.minLat + ((b.maxLat - b.minLat) * i) / steps;
  const ring: [number, number][] = [];
  for (let i = 0; i <= steps; i++) ring.push([lonAt(i), b.minLat]);
  for (let i = 1; i <= steps; i++) ring.push([e, latAt(i)]);
  for (let i = steps - 1; i >= 0; i--) ring.push([lonAt(i), b.maxLat]);
  for (let i = steps - 1; i >= 0; i--) ring.push([w, latAt(i)]);
  return ring.reverse();
}
