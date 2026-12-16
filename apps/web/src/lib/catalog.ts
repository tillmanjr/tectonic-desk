import type { ApiEvent, ApiEventGrid, ApiRegion, ApiSummaryBin, SummaryBy } from "@tectonic/shared";
import { computed, ref, shallowRef, type ComputedRef, type Ref, type ShallowRef } from "vue";
import { errorMessage, type ApiClient, type EventsFilterQuery } from "./api.js";
import { applyFilter, EMPTY_FILTER, type EventFilter, type Range } from "./filters.js";

export const EVENT_LIMIT = 2000;

/** The server filter for a window: the range when given, else the preset's trailing days up to now. */
export function filterQueryFor(
  region: ApiRegion,
  now: Date,
  range: Range | null,
  minMag: number,
): EventsFilterQuery {
  const q: EventsFilterQuery = {
    since:
      range === null ? new Date(now.getTime() - region.days * 864e5).toISOString() : range.since,
    minMag,
  };
  if (range !== null) q.until = range.until;
  if (region.bbox !== null) {
    const b = region.bbox;
    q.bbox = `${String(b.minLon)},${String(b.minLat)},${String(b.maxLon)},${String(b.maxLat)}`;
  }
  return q;
}

/**
 * The lowest floor whose window count fits the budget: the requested floor
 * itself, else the summary's whole-magnitude bands at or above it (M5, M6,
 * M7). M7 when nothing fits, or the request when that is higher still.
 */
export function chooseFloor(requested: number, bins: ApiSummaryBin[], budget: number): number {
  const sum = (of: (b: ApiSummaryBin) => number): number => bins.reduce((a, b) => a + of(b), 0);
  const counts: [number, number][] = [
    [requested, sum((b) => b.count)],
    [5, sum((b) => b.mags.m5 + b.mags.m6 + b.mags.m7)],
    [6, sum((b) => b.mags.m6 + b.mags.m7)],
    [7, sum((b) => b.mags.m7)],
  ];
  for (const [m, n] of counts) if (m >= requested && n <= budget) return m;
  return Math.max(7, requested);
}

/** Density cell size in degrees: coarse for the world, finer for a bounded view. */
export function gridCellFor(region: ApiRegion): number {
  return region.bbox === null ? 2 : 0.5;
}

/** What the server said about the loaded window. */
export interface WindowStats {
  /** Floor of the loaded list: the requested floor, or the band it was raised to. */
  floor: number;
  /** Events in the window at the requested floor. */
  total: number;
  by: SummaryBy;
  bins: ApiSummaryBin[];
  /** Density at the requested floor; null unless the floor was raised. */
  grid: ApiEventGrid | null;
}

/** A narrowing of the events beyond the server query: a label for the summary, and the test. */
export interface EventScope {
  label: string;
  /** The fault traces the scope is drawn from, for the map to show. */
  faultIds: readonly string[];
  keep: (e: ApiEvent) => boolean;
}

export interface Catalog {
  regions: ShallowRef<ApiRegion[]>;
  /** The reader's own regions (from `my-regions.ts`), selectable like the presets. */
  mine: Readonly<ShallowRef<ApiRegion[]>>;
  /** Replaces the reader's regions; reloads the active one when its query changed. */
  setMine(list: ApiRegion[]): void;
  region: ComputedRef<ApiRegion | null>;
  /** The preset window: feeds the summary tiles and the major-event cards. */
  events: ComputedRef<ApiEvent[]>;
  /** What a reader's region narrows every list to (quakes near chosen faults), or null. */
  scope: Readonly<ShallowRef<EventScope | null>>;
  setScope(s: EventScope | null): void;
  truncated: Ref<boolean>;
  /** True while the preset window or the date range is being fetched. */
  loading: ComputedRef<boolean>;
  /** False from a region switch until its preset list has loaded or failed; refetches leave it true. */
  eventsReady: Readonly<Ref<boolean>>;
  error: Ref<string | null>;
  selectedId: Ref<string | null>;
  /** The selected event as loaded: from the window shown, else the preset window; null when neither holds it. */
  selected: ComputedRef<ApiEvent | null>;
  /** Magnitude and depth bounds applied to the map, table and charts. */
  filter: Ref<EventFilter>;
  /** The server-side date window of the map, table and charts; null only before a region is set. */
  range: Ref<Range | null>;
  /** The events of `range` when set, else the preset window. */
  windowEvents: ComputedRef<ApiEvent[]>;
  filtered: ComputedRef<ApiEvent[]>;
  /** The floor asked for: the preset's, raised by the filter minimum. */
  requested: ComputedRef<number>;
  /** The floor in force: `requested`, or the band the window was raised to so the list fits. */
  floor: ComputedRef<number>;
  /** The loaded window's summary and density; null until a range has loaded. */
  stats: ShallowRef<WindowStats | null>;
  /** True when the list floor is above the requested one. */
  raised: ComputedRef<boolean>;
  /** Events in the window at the requested floor, else the loaded count. */
  windowTotal: ComputedRef<number>;
  /** Keep the markers off the map without changing anything else; in memory only. */
  hideMarkers: Ref<boolean>;
  setFilter(f: EventFilter): void;
  setRange(r: Range | null): void;
  /** The active region; throws when none is set (components below the region guard never see that). */
  requireRegion(): ApiRegion;
  /** Loads the region presets. */
  init(): Promise<void>;
  /** Switches region and loads its events; false when the id is unknown. */
  setRegion(id: string): Promise<boolean>;
  select(id: string | null): void;
  /** Reloads the current region's events, keeping the selection. */
  refetch(): Promise<void>;
}

const sameRange = (a: Range | null, b: Range | null): boolean =>
  a === b || (a !== null && b !== null && a.since === b.since && a.until === b.until);

export function createCatalog(api: ApiClient, now: () => Date): Catalog {
  const regions = shallowRef<ApiRegion[]>([]);
  const regionId = ref<string | null>(null);
  // The lists as fetched; `events` and the window are these narrowed by the scope.
  const liveEvents = shallowRef<ApiEvent[]>([]);
  const rangeLoaded = shallowRef<ApiEvent[] | null>(null);
  const scope = shallowRef<EventScope | null>(null);
  const scoped = (list: ApiEvent[]): ApiEvent[] => {
    const s = scope.value;
    return s === null ? list : list.filter(s.keep);
  };
  const events = computed(() => scoped(liveEvents.value));
  const rangeEvents = computed(() =>
    rangeLoaded.value === null ? null : scoped(rangeLoaded.value),
  );
  const stats = shallowRef<WindowStats | null>(null);
  const truncated = ref(false);
  // The preset and range loads overlap; each keeps its own flag so one ending does not end both.
  const liveLoading = ref(false);
  const rangeLoading = ref(false);
  const loading = computed(() => liveLoading.value || rangeLoading.value);
  const eventsReady = ref(false);
  const error = ref<string | null>(null);
  const selectedId = ref<string | null>(null);
  const mine = shallowRef<ApiRegion[]>([]);
  const findRegion = (id: string | null): ApiRegion | undefined =>
    regions.value.find((r) => r.id === id) ?? mine.value.find((r) => r.id === id);
  const region = computed(() => findRegion(regionId.value) ?? null);
  const filter = ref<EventFilter>(EMPTY_FILTER);
  const range = ref<Range | null>(null);
  const hideMarkers = ref(false);
  const windowEvents = computed(() => rangeEvents.value ?? events.value);
  const selected = computed(() => {
    const id = selectedId.value;
    return (
      windowEvents.value.find((e) => e.id === id) ?? events.value.find((e) => e.id === id) ?? null
    );
  });
  const filtered = computed(() => applyFilter(windowEvents.value, filter.value));
  const requested = computed(() => {
    const base = region.value?.minMag ?? 0;
    const min = filter.value.minMag;
    return min === null ? base : Math.max(base, min);
  });
  const floor = computed(() => {
    const s = stats.value;
    return s === null ? requested.value : Math.max(s.floor, requested.value);
  });
  const raised = computed(() => floor.value > requested.value);
  // The server counts the whole box; under a scope only the loaded, narrowed list can be counted.
  const windowTotal = computed(() =>
    scope.value === null
      ? (stats.value?.total ?? windowEvents.value.length)
      : windowEvents.value.length,
  );
  let seq = 0;
  let rangeSeq = 0;

  async function load(r: ApiRegion): Promise<void> {
    const token = ++seq;
    liveLoading.value = true;
    error.value = null;
    try {
      const list = await api.events({
        ...filterQueryFor(r, now(), null, r.minMag),
        limit: EVENT_LIMIT,
      });
      if (token !== seq) return;
      liveEvents.value = list.events;
      if (range.value === null) truncated.value = list.truncated;
    } catch (e) {
      if (token !== seq) return;
      error.value = errorMessage(e);
    } finally {
      if (token === seq) {
        liveLoading.value = false;
        eventsReady.value = true;
      }
    }
  }

  async function loadRange(r: ApiRegion, win: Range): Promise<void> {
    const token = ++rangeSeq;
    rangeLoading.value = true;
    error.value = null;
    try {
      const req = requested.value;
      // The depth range narrows the window's summary, grid and list alike (backlog item 7).
      const { minDepth, maxDepth } = filter.value;
      const base = filterQueryFor(r, now(), win, req);
      if (minDepth !== null) base.minDepth = minDepth;
      if (maxDepth !== null) base.maxDepth = maxDepth;
      const s = await api.summary(base);
      if (token !== rangeSeq) return;
      const lower = chooseFloor(req, s.bins, EVENT_LIMIT);
      const [list, grid] = await Promise.all([
        api.events({ ...base, minMag: lower, limit: EVENT_LIMIT }),
        lower > req ? api.grid({ ...base, cell: gridCellFor(r) }) : Promise.resolve(null),
      ]);
      if (token !== rangeSeq) return;
      rangeLoaded.value = list.events;
      truncated.value = list.truncated;
      stats.value = {
        floor: lower,
        total: s.bins.reduce((a, b) => a + b.count, 0),
        by: s.by,
        bins: s.bins,
        grid,
      };
    } catch (e) {
      if (token !== rangeSeq) return;
      error.value = errorMessage(e);
    } finally {
      if (token === rangeSeq) rangeLoading.value = false;
    }
  }

  async function loadAll(r: ApiRegion): Promise<void> {
    const win = range.value;
    await Promise.all([load(r), win === null ? Promise.resolve() : loadRange(r, win)]);
  }

  /** Forgets the loaded window and invalidates any answer still in flight for it. */
  function dropRange(): void {
    rangeSeq += 1;
    rangeLoading.value = false;
    rangeLoaded.value = null;
    stats.value = null;
  }

  return {
    regions,
    scope,
    setScope(s) {
      scope.value = s;
    },
    mine,
    setMine(list) {
      const before = region.value;
      mine.value = list;
      const after = region.value;
      if (before === null || after === null) return;
      const queryOf = (r: ApiRegion) => JSON.stringify([r.bbox, r.minMag, r.days]);
      if (queryOf(before) !== queryOf(after)) void loadAll(after);
    },
    region,
    events,
    truncated,
    loading,
    eventsReady,
    error,
    selectedId,
    selected,
    filter,
    range,
    windowEvents,
    filtered,
    requested,
    floor,
    stats,
    raised,
    windowTotal,
    hideMarkers,
    setFilter(f) {
      const before = requested.value;
      const depthChanged =
        f.minDepth !== filter.value.minDepth || f.maxDepth !== filter.value.maxDepth;
      filter.value = f;
      const reg = region.value;
      const win = range.value;
      if ((requested.value === before && !depthChanged) || reg === null || win === null) return;
      void loadRange(reg, win);
    },
    setRange(r) {
      if (sameRange(range.value, r)) return;
      range.value = r;
      dropRange();
      const reg = region.value;
      if (r === null || reg === null) return;
      void loadRange(reg, r);
    },
    requireRegion() {
      const r = region.value;
      if (r === null) throw new Error("no region selected");
      return r;
    },
    async init() {
      try {
        regions.value = await api.regions();
      } catch (e) {
        error.value = errorMessage(e);
      }
    },
    async setRegion(id) {
      const r = findRegion(id);
      if (r === undefined) return false;
      if (regionId.value === id) return true;
      regionId.value = id;
      selectedId.value = null;
      liveEvents.value = [];
      eventsReady.value = false;
      dropRange();
      truncated.value = false;
      await loadAll(r);
      return true;
    },
    select(id) {
      selectedId.value = id;
    },
    async refetch() {
      const r = region.value;
      if (r !== null) await loadAll(r);
    },
  };
}
