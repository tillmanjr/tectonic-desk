import type { BBox } from "./index.js";

/** What a reader-defined region shows. */
export type RegionContent = "everything" | "earthquakes" | "volcanoes";

/** Earthquakes: all in the box, or only those within `km` of the chosen Quaternary faults (by id). */
export type FaultChoice = { mode: "all" } | { mode: "near"; ids: string[]; km: number };
/** Volcanoes: all Holocene volcanoes in the box, or the chosen ones (GVP numbers). */
export type VolcanoChoice = { mode: "all" } | { mode: "chosen"; ids: number[] };

/** Reader-defined region ids start `my-`, so they never collide with a preset or a server region. */
export type MyRegionId = `my-${string}`;

/** A region the reader defined; `bbox` may cross the antimeridian (minLon > maxLon). */
export interface MyRegion {
  id: MyRegionId;
  name: string;
  bbox: BBox;
  content: RegionContent;
  minMag: number;
  days: number;
  faults: FaultChoice;
  volcanoes: VolcanoChoice;
}
export type MyRegionDraft = Omit<MyRegion, "id">;

/** Form field → what is wrong with it. */
export type MyRegionErrors = Partial<
  Record<"name" | "w" | "s" | "e" | "n" | "mag" | "days" | "km" | "faults" | "volcanoes", string>
>;

export const isMyRegionId = (id: string): id is MyRegionId => /^my-[a-z0-9]+$/.test(id);

/** Degrees of longitude the box spans, east of its west edge. */
export function lonSpan(b: BBox): number {
  const d = b.maxLon - b.minLon;
  return d > 0 ? d : d + 360;
}

const lonIn = (lon: number, b: BBox): boolean =>
  b.minLon <= b.maxLon ? lon >= b.minLon && lon <= b.maxLon : lon >= b.minLon || lon <= b.maxLon;

export const inBox = (lon: number, lat: number, b: BBox): boolean =>
  lat >= b.minLat && lat <= b.maxLat && lonIn(lon, b);

/** Two boxes overlap when their latitudes do and one's west edge lies in the other's longitudes. */
export const boxesOverlap = (a: BBox, b: BBox): boolean =>
  a.minLat <= b.maxLat && a.maxLat >= b.minLat && (lonIn(b.minLon, a) || lonIn(a.minLon, b));

const within = (v: number, lo: number, hi: number): boolean => v >= lo && v <= hi;

export const showsEarthquakes = (c: RegionContent): boolean => c !== "volcanoes";
export const showsVolcanoes = (c: RegionContent): boolean => c !== "earthquakes";

export function myRegionErrors(d: MyRegionDraft): MyRegionErrors {
  const e: MyRegionErrors = {};
  const b = d.bbox;
  if (d.name.trim() === "") e.name = "Give the region a name.";
  if (!within(b.minLon, -180, 180)) e.w = "West must be between −180 and 180.";
  if (!within(b.maxLon, -180, 180)) e.e = "East must be between −180 and 180.";
  if (!within(b.minLat, -90, 90)) e.s = "South must be between −90 and 90.";
  if (!within(b.maxLat, -90, 90)) e.n = "North must be between −90 and 90.";
  if (e.s === undefined && e.n === undefined && b.minLat >= b.maxLat) {
    e.s = "South must be less than North.";
  }
  if (e.e === undefined && b.minLon === b.maxLon) e.e = "East and West can't be equal.";
  if (showsEarthquakes(d.content)) {
    if (!within(d.minMag, -2, 10)) e.mag = "Magnitude floor must be between −2 and 10.";
    if (!Number.isInteger(d.days) || d.days < 1) {
      e.days = "The window must be a whole number of days, at least 1.";
    }
    if (d.faults.mode === "near") {
      if (d.faults.ids.length === 0) {
        e.faults = "Choose at least one fault, or pick All in the box.";
      }
      if (!within(d.faults.km, 1, 100)) e.km = "Distance must be between 1 and 100 km.";
    }
  }
  if (showsVolcanoes(d.content) && d.volcanoes.mode === "chosen" && d.volcanoes.ids.length === 0) {
    e.volcanoes = "Choose at least one volcano, or pick All in the box.";
  }
  return e;
}
