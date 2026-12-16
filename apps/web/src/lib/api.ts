import type {
  ApiDepthType,
  ApiError,
  ApiEventDetail,
  ApiEventGrid,
  ApiEventList,
  ApiEventSummary,
  ApiRegion,
  ApiCoverage,
  ApiStatus,
  ApiVolcanoChanges,
  ApiVolcanoDetail,
  ApiVolcanoReportList,
  ApiRelief,
  ApiShakeMap,
  ApiAuroraFrame,
  ApiAuroraIndex,
  ApiSpaceNow,
  ApiSpaceWindow,
  ApiSunFrames,
  ApiSunMovie,
  ApiVolcanoStatusList,
  FieldsFile,
  SunKey,
  SunMovieSize,
  SunSize,
} from "@tectonic/shared";

/** The window filters shared by the list and the aggregates. */
export interface EventsFilterQuery {
  since: string;
  until?: string;
  minMag?: number;
  minDepth?: number;
  maxDepth?: number;
  bbox?: string;
}
export interface EventsQuery extends EventsFilterQuery {
  limit?: number;
}
export interface GridQuery extends EventsFilterQuery {
  cell: number;
}

export type GeoName = "plates" | "wc-land" | "wc-states" | "wc-qfaults" | "volcanoes" | "eruptions";

/** Function-typed properties (not methods) so tests can reference the spies unbound. */
export interface ApiClient {
  regions: () => Promise<ApiRegion[]>;
  /** The backfilled spans: how far back the catalogue is complete, by floor and box. */
  coverage: () => Promise<ApiCoverage>;
  events: (query: EventsQuery) => Promise<ApiEventList>;
  summary: (query: EventsFilterQuery) => Promise<ApiEventSummary>;
  grid: (query: GridQuery) => Promise<ApiEventGrid>;
  event: (id: string) => Promise<ApiEventDetail>;
  status: () => Promise<ApiStatus>;
  geo: (name: GeoName) => Promise<unknown>;
  volcanoStatus: () => Promise<ApiVolcanoStatusList>;
  volcanoChanges: (days: number) => Promise<ApiVolcanoChanges>;
  volcanoReports: (weeks: number) => Promise<ApiVolcanoReportList>;
  volcano: (number: number) => Promise<ApiVolcanoDetail>;
  /** The gravity and magnetic rasters file, a static asset beside the app rather than an API route. */
  fields: () => Promise<FieldsFile>;
  /** Elevations along a section line (`lon1,lat1,lon2,lat2`), `n` samples. */
  relief: (section: string, n: number) => Promise<ApiRelief>;
  /** The latest space weather readings, scales and events. */
  spaceNow: () => Promise<ApiSpaceNow>;
  /** Space weather series and events between two ISO instants. */
  spaceWindow: (from: string, to: string) => Promise<ApiSpaceWindow>;
  /** The aurora frames in store, newest last, without grids. */
  auroraIndex: () => Promise<ApiAuroraIndex>;
  /** One aurora frame by observation time, grid as base64. */
  auroraFrame: (observed: string) => Promise<ApiAuroraFrame>;
  /** The event's preferred USGS ShakeMap as an MMI grid; 404 when it has none. */
  shakemap: (eventId: string) => Promise<ApiShakeMap>;
  /** The preferred origin's depth type, looked up in ComCat when the store lacks it. */
  depthType: (eventId: string) => Promise<ApiDepthType>;
  /** The seven Sun frames the server holds, with their upstream times. */
  sunFrames: () => Promise<ApiSunFrames>;
  /** A generated movie of one channel over a span: queued on the first call, its build state after. */
  sunMovie: (key: SunKey, from: string, to: string, size: SunMovieSize) => Promise<ApiSunMovie>;
  /** The URL of one Sun frame; the time rides along so a new frame is a new URL under the hour's cache. */
  sunImageUrl: (key: SunKey, size: SunSize, time: string | null) => string;
}

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function toParams(q: EventsFilterQuery & { limit?: number; cell?: number }): string {
  const p = new URLSearchParams();
  p.set("since", q.since);
  if (q.until !== undefined) p.set("until", q.until);
  if (q.minMag !== undefined) p.set("minMag", String(q.minMag));
  if (q.bbox !== undefined) p.set("bbox", q.bbox);
  if (q.limit !== undefined) p.set("limit", String(q.limit));
  if (q.cell !== undefined) p.set("cell", String(q.cell));
  return p.toString();
}

export function createApiClient(fetchFn: FetchLike, base = "/api"): ApiClient {
  async function getUrl<T>(url: string): Promise<T> {
    const res = await fetchFn(url, { headers: { accept: "application/json" } });
    if (!res.ok) {
      let message = `HTTP ${String(res.status)}`;
      try {
        const body = (await res.json()) as Partial<ApiError> | null;
        if (typeof body?.error === "string") message = body.error;
      } catch {
        // body was not JSON; keep the status message
      }
      throw new ApiRequestError(res.status, message);
    }
    return (await res.json()) as T;
  }
  const get = <T>(path: string): Promise<T> => getUrl(base + path);
  return {
    regions: () => get("/regions"),
    coverage: () => get("/catalog/coverage"),
    events: (query) => get(`/events?${toParams(query)}`),
    summary: (query) => get(`/events/summary?${toParams(query)}`),
    grid: (query) => get(`/events/grid?${toParams(query)}`),
    event: (id) => get(`/events/${encodeURIComponent(id)}`),
    shakemap: (id) => get(`/events/${encodeURIComponent(id)}/shakemap`),
    depthType: (id) => get(`/events/${encodeURIComponent(id)}/depth-type`),
    status: () => get("/status"),
    geo: (name) => get(`/geo/${name}`),
    volcanoStatus: () => get("/volcanoes/status"),
    volcanoChanges: (days) => get(`/volcanoes/changes?days=${String(days)}`),
    volcanoReports: (weeks) => get(`/volcanoes/reports?weeks=${String(weeks)}`),
    volcano: (number) => get(`/volcanoes/${String(number)}`),
    fields: () => getUrl("/fields/fields.json"),
    relief: (section, n) => get(`/relief?section=${encodeURIComponent(section)}&n=${String(n)}`),
    spaceNow: () => get("/space/now"),
    spaceWindow: (from, to) =>
      get(`/space/window?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
    auroraIndex: () => get("/space/aurora"),
    auroraFrame: (observed) => get(`/space/aurora/${encodeURIComponent(observed)}`),
    sunFrames: () => get("/space/sun"),
    sunMovie: (key, from, to, size) =>
      get(
        `/space/sun/${key}/movie?${new URLSearchParams({ from, to, size: String(size) }).toString()}`,
      ),
    sunImageUrl: (key, size, time) =>
      `${base}/space/sun/${key}/${String(size)}.jpg?t=${encodeURIComponent(time ?? "0")}`,
  };
}
