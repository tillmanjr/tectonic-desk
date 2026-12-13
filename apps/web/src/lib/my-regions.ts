import {
  isMyRegionId,
  lonSpan,
  showsEarthquakes,
  showsVolcanoes,
  type ApiRegion,
  type BBox,
  type FaultChoice,
  type MyRegion,
  type MyRegionDraft,
  type RegionContent,
  type VolcanoChoice,
} from "@tectonic/shared";
import { ref, type Ref } from "vue";

/** What `localStorage` holds and what an export file carries. */
export interface MyRegionsDocument {
  regions: MyRegion[];
  /** At most two ids, shown inline first. */
  pinned: string[];
  /** Most recently used first. */
  recent: string[];
}
/** What an import did: regions added, identical ones skipped, and differing ones left for the reader. */
export interface ImportReport {
  added: number;
  same: number;
  conflicts: MyRegion[];
}
/** The custom tabs for one page: inline, the active one from More, the rest, and how many the page hides. */
export interface TabLayout {
  inline: MyRegion[];
  temp: MyRegion | null;
  more: MyRegion[];
  hidden: number;
}
/** Pages a region tab can appear on. */
export type RegionPage = "earthquakes" | "volcanoes" | "active";

export interface MyRegionsStore {
  list: Readonly<Ref<MyRegion[]>>;
  pinned: Readonly<Ref<string[]>>;
  recent: Readonly<Ref<string[]>>;
  find(id: string): MyRegion | undefined;
  /** Adds a draft under a new id, or replaces the region with the same id. */
  save(r: MyRegionDraft | MyRegion): MyRegion;
  remove(id: string): void;
  /** False when two are already pinned or the id is unknown. */
  pin(id: string): boolean;
  unpin(id: string): void;
  used(id: string): void;
  exportText(now: Date): string;
  importText(raw: string): ImportReport;
  /** Settles a conflict from an import: keep the region here, or take the imported one. */
  resolve(theirs: MyRegion, keep: "mine" | "theirs"): void;
}

export const MY_REGIONS_KEY = "tectonic.regions";
export const MAX_PINNED = 2;
export const INLINE_TABS = 2;
const CONTENTS: readonly string[] = ["everything", "earthquakes", "volcanoes"];

type StorageLike = Pick<Storage, "getItem" | "setItem">;

/** Above this many degrees on its longest side a box is drawn in Natural Earth, not a fitted conic. */
export const CONIC_MAX_DEG = 60;
export const projectionNameFor = (b: BBox): "conic conformal" | "Natural Earth" =>
  Math.max(lonSpan(b), b.maxLat - b.minLat) > CONIC_MAX_DEG ? "Natural Earth" : "conic conformal";

/** Wraps a longitude into −180…180. */
const wrapLon = (lon: number): number => (lon > 180 ? lon - 360 : lon < -180 ? lon + 360 : lon);
/** A 20° box at mid-northern latitudes on the global map's centre meridian: in view beside the form. */
const boxAround = (centre: number): BBox => ({
  minLon: wrapLon(centre - 10),
  minLat: 25,
  maxLon: wrapLon(centre + 10),
  maxLat: 45,
});
/**
 * A new region with the defaults (M2.5+ · 30 d, everything), over `bbox` when the view has one,
 * else in the middle of the global map centred on `centre`.
 */
export const newDraft = (bbox: BBox | null, centre: number): MyRegionDraft => ({
  name: "",
  bbox: bbox ?? boxAround(centre),
  content: "everything",
  minMag: 2.5,
  days: 30,
  faults: { mode: "all" },
  volcanoes: { mode: "all" },
});

/** A plain deep copy: safe to clone, edit or store without touching the original or its proxies. */
export const copyOf = (r: MyRegion): MyRegion => ({
  ...r,
  bbox: { ...r.bbox },
  faults: r.faults.mode === "near" ? { ...r.faults, ids: [...r.faults.ids] } : { mode: "all" },
  volcanoes:
    r.volcanoes.mode === "chosen" ? { mode: "chosen", ids: [...r.volcanoes.ids] } : { mode: "all" },
});

export const regionsFileName = (now: Date): string =>
  `tectonic-regions-${now.toISOString().slice(0, 10)}.json`;

export const fitsPage = (content: RegionContent, page: RegionPage): boolean =>
  page === "active" ||
  (page === "earthquakes" ? showsEarthquakes(content) : showsVolcanoes(content));

export function toApiRegion(r: MyRegion): ApiRegion {
  const what = showsEarthquakes(r.content)
    ? `M${String(r.minMag)}+ · past ${String(r.days)} days`
    : "volcanoes";
  return {
    id: r.id,
    name: r.name,
    subtitle: `Your region · ${what}`,
    minMag: r.minMag,
    days: r.days,
    bbox: r.bbox,
  };
}

export function tabLayout(
  regions: readonly MyRegion[],
  pinned: readonly string[],
  recent: readonly string[],
  active: string | null,
  page: RegionPage,
): TabLayout {
  const fit = regions.filter((r) => fitsPage(r.content, page));
  const rank = (r: MyRegion): number => {
    const p = pinned.indexOf(r.id);
    if (p >= 0) return p;
    const u = recent.indexOf(r.id);
    return MAX_PINNED + (u >= 0 ? u : recent.length);
  };
  // A stable sort keeps the saved order among regions neither pinned nor used.
  const inline = [...fit].sort((a, b) => rank(a) - rank(b)).slice(0, INLINE_TABS);
  const more = fit.filter((r) => !inline.includes(r));
  const temp = more.find((r) => r.id === active) ?? null;
  return { inline, temp, more, hidden: regions.length - fit.length };
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === "number";
const isContent = (v: unknown): v is RegionContent => typeof v === "string" && CONTENTS.includes(v);

function bboxOf(v: unknown): BBox | null {
  if (!isObject(v)) return null;
  const { minLon, minLat, maxLon, maxLat } = v;
  return isNum(minLon) && isNum(minLat) && isNum(maxLon) && isNum(maxLat)
    ? { minLon, minLat, maxLon, maxLat }
    : null;
}
function faultsOf(v: unknown): FaultChoice | null {
  if (!isObject(v)) return null;
  if (v.mode === "all") return { mode: "all" };
  const { ids, km } = v;
  if (v.mode !== "near" || !Array.isArray(ids) || !isNum(km)) return null;
  const strings = ids.filter((x): x is string => typeof x === "string");
  return strings.length === ids.length ? { mode: "near", ids: strings, km } : null;
}
function volcanoesOf(v: unknown): VolcanoChoice | null {
  if (!isObject(v)) return null;
  if (v.mode === "all") return { mode: "all" };
  const { ids } = v;
  if (v.mode !== "chosen" || !Array.isArray(ids)) return null;
  const nums = ids.filter(isNum);
  return nums.length === ids.length ? { mode: "chosen", ids: nums } : null;
}
function regionOf(v: unknown): MyRegion | null {
  if (!isObject(v)) return null;
  const { id, name, content, minMag, days } = v;
  const bbox = bboxOf(v.bbox);
  const faults = faultsOf(v.faults);
  const volcanoes = volcanoesOf(v.volcanoes);
  if (
    typeof id !== "string" ||
    !isMyRegionId(id) ||
    typeof name !== "string" ||
    !isContent(content) ||
    !isNum(minMag) ||
    !isNum(days) ||
    bbox === null ||
    faults === null ||
    volcanoes === null
  ) {
    return null;
  }
  return { id, name, bbox, content, minMag, days, faults, volcanoes };
}

function parseJson(raw: string | null): unknown {
  try {
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

/** A stored or exported document; anything malformed is dropped, never thrown. */
export function parseMyRegions(raw: string | null): MyRegionsDocument {
  const v = parseJson(raw);
  if (!isObject(v) || !Array.isArray(v.regions)) return { regions: [], pinned: [], recent: [] };
  const regions = v.regions.map(regionOf).filter((r): r is MyRegion => r !== null);
  const known = new Set<string>(regions.map((r) => r.id));
  const idsOf = (x: unknown): string[] =>
    Array.isArray(x) ? x.filter((id): id is string => typeof id === "string" && known.has(id)) : [];
  return { regions, pinned: idsOf(v.pinned).slice(0, MAX_PINNED), recent: idsOf(v.recent) };
}

const randomId = (): string => Math.random().toString(36).slice(2, 10);

function readRaw(storage: StorageLike | null): string | null {
  try {
    return storage?.getItem(MY_REGIONS_KEY) ?? null;
  } catch {
    return null;
  }
}

/** The reader's own regions, persisted in this browser only; `storage: null` keeps them in memory. */
export function createMyRegions(
  storage: StorageLike | null = localStorage,
  newId: () => string = randomId,
): MyRegionsStore {
  const initial = parseMyRegions(readRaw(storage));
  const list = ref<MyRegion[]>(initial.regions);
  const pinned = ref<string[]>(initial.pinned);
  const recent = ref<string[]>(initial.recent);
  const doc = (): MyRegionsDocument => ({
    regions: list.value,
    pinned: pinned.value,
    recent: recent.value,
  });
  function persist(): void {
    try {
      storage?.setItem(MY_REGIONS_KEY, JSON.stringify({ v: 1, ...doc() }));
    } catch {
      // storage full or disabled; the change still applies for this page
    }
  }
  const find = (id: string): MyRegion | undefined => list.value.find((r) => r.id === id);
  function put(r: MyRegion): void {
    const i = list.value.findIndex((x) => x.id === r.id);
    list.value = i < 0 ? [...list.value, r] : list.value.map((x, j) => (j === i ? r : x));
  }
  return {
    list,
    pinned,
    recent,
    find,
    save(r) {
      const id = "id" in r ? r.id : (`my-${newId()}` as const);
      const saved = copyOf({ ...r, id, name: r.name.trim() });
      put(saved);
      persist();
      return saved;
    },
    remove(id) {
      list.value = list.value.filter((r) => r.id !== id);
      pinned.value = pinned.value.filter((x) => x !== id);
      recent.value = recent.value.filter((x) => x !== id);
      persist();
    },
    pin(id) {
      if (find(id) === undefined) return false;
      if (pinned.value.includes(id)) return true;
      if (pinned.value.length >= MAX_PINNED) return false;
      pinned.value = [...pinned.value, id];
      persist();
      return true;
    },
    unpin(id) {
      pinned.value = pinned.value.filter((x) => x !== id);
      persist();
    },
    used(id) {
      if (find(id) === undefined) return;
      recent.value = [id, ...recent.value.filter((x) => x !== id)];
      persist();
    },
    exportText(now) {
      return JSON.stringify({ v: 1, exported: now.toISOString(), ...doc() }, null, 2);
    },
    importText(raw) {
      const report: ImportReport = { added: 0, same: 0, conflicts: [] };
      for (const r of parseMyRegions(raw).regions) {
        const mine = find(r.id);
        if (mine === undefined) {
          put(r);
          report.added++;
          // regionOf rebuilds both in one key order, so the strings compare the content.
        } else if (JSON.stringify(regionOf(mine)) === JSON.stringify(r)) report.same++;
        else report.conflicts.push(r);
      }
      persist();
      return report;
    },
    resolve(theirs, keep) {
      if (keep === "mine") return;
      put(theirs);
      persist();
    },
  };
}
