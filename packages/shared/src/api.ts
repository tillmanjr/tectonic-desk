import type {
  BBox,
  EventRevision,
  StoredEvent,
  StoredMechanism,
  StoredVolcanoReport,
  StoredVolcanoStatus,
} from "./index.js";
import type { MyRegionId } from "./my-region.js";
import type { AuroraFrameMeta, SpaceAlert, SpaceFlare, SpaceScales, SpaceSeries } from "./space.js";
import type { ShakeMap } from "./shakemap.js";
import type { GeneratedMovie, SunFrameMeta } from "./sun.js";

/** The wire form of a domain object: Date becomes an ISO 8601 UTC string. */
export type Json<T> = {
  [K in keyof T]: T[K] extends Date ? string : T[K] extends Date | null ? string | null : T[K];
};

export type ApiMechanism = Omit<Json<StoredMechanism>, "raw">;

/** A listed event. `mechanisms` holds the preferred product per kind. */
export interface ApiEvent extends Omit<
  Json<StoredEvent>,
  "raw" | "firstSeen" | "lastSeen" | "detailCheckedUpdated"
> {
  mechanisms: ApiMechanism[];
}

/** A revision as the API sends it, within its event's detail. */
export type ApiRevision = Omit<Json<EventRevision>, "eventId">;

/** One event with every mechanism product, the raw USGS feed properties and its revisions, oldest first. */
export interface ApiEventDetail extends Omit<Json<StoredEvent>, "raw"> {
  mechanisms: ApiMechanism[];
  usgs: Record<string, unknown>;
  /** Absent from a response cached before revisions were sent. */
  revisions?: ApiRevision[];
}

/**
 * `GET /api/events/:id/depth-type`: the origin's depth type, `none` when ComCat gives none,
 * null when ComCat's detail describes another depth than the stored one.
 */
export interface ApiDepthType {
  depthType: string | null;
}

/** The filters applied to a request, after defaults. */
export interface ApiEventFilter {
  since: string;
  until: string | null;
  minMag: number | null;
  minDepth: number | null;
  maxDepth: number | null;
  bbox: BBox | null;
}

export interface ApiEventQuery extends ApiEventFilter {
  limit: number;
}

export interface ApiEventCount {
  count: number;
  query: ApiEventFilter;
}

export type SummaryBy = "day" | "month" | "year";

/** Counts by magnitude class; events without a magnitude are in the bin's `count` only. */
export interface ApiMagBands {
  lt4: number;
  m4: number;
  m5: number;
  m6: number;
  m7: number;
}

export interface ApiSummaryBin {
  /** Start of the bin (UTC day, month or year). Empty bins are omitted. */
  start: string;
  count: number;
  maxMag: number | null;
  mags: ApiMagBands;
}

export interface ApiEventSummary {
  by: SummaryBy;
  bins: ApiSummaryBin[];
  query: ApiEventFilter;
}

/** One grid cell, keyed by its south-west corner in degrees. */
export interface ApiGridCell {
  lat: number;
  lon: number;
  count: number;
  maxMag: number | null;
}

export interface ApiEventGrid {
  cell: number;
  cells: ApiGridCell[];
  query: ApiEventFilter;
}

/** A contiguous span of backfill windows that are complete and frozen. */
export interface ApiCoverageSpan {
  from: string;
  to: string;
  minMag: number | null;
  bbox: string | null;
  events: number;
  windows: number;
}

export interface ApiCoverage {
  spans: ApiCoverageSpan[];
}

export interface ApiEventList {
  events: ApiEvent[];
  count: number;
  /** True when the result filled `limit`; narrow the window or raise the limit. */
  truncated: boolean;
  query: ApiEventQuery;
}

/** The presets, or a reader-defined region (stored in the browser, never served). */
export type RegionId = "global" | "wc" | MyRegionId;

export interface ApiRegion {
  id: RegionId;
  name: string;
  subtitle: string;
  minMag: number;
  days: number;
  bbox: BBox | null;
}

export type RunKind =
  "feed_day" | "feed_week" | "backfill" | "details" | "volcano_status" | "volcano_reports";

export interface ApiRun {
  id: number;
  kind: RunKind;
  startedAt: string;
  finishedAt: string | null;
  ok: boolean | null;
  eventsInserted: number;
  eventsUpdated: number;
  eventsSkipped: number;
  detailsFetched: number;
  mechanismsUpserted: number;
  /** Stored events replaced by an event listing them as aliases; null on runs from before it was recorded. */
  eventsMerged: number | null;
  error: string | null;
  detail: Record<string, unknown>;
}

export interface ApiStatus {
  generatedAt: string;
  events: {
    total: number;
    newest: string | null;
    oldest: string | null;
    /** Events with at least one mechanism row. */
    withMechanism: number;
  };
  mechanisms: { total: number };
  runs: Record<RunKind, ApiRun | null>;
  /** Latest finished_at of a successful feed_day or feed_week run. */
  lastSuccessfulFeed: string | null;
}

export type ApiVolcanoStatus = Json<StoredVolcanoStatus>;
export type ApiVolcanoReport = Json<StoredVolcanoReport>;

/** The latest state per monitored volcano and source. */
export interface ApiVolcanoStatusList {
  generatedAt: string;
  statuses: ApiVolcanoStatus[];
}

export interface ApiVolcanoChanges {
  days: number;
  changes: ApiVolcanoStatus[];
}

export interface ApiVolcanoReportList {
  weeks: number;
  reports: ApiVolcanoReport[];
}

/** Everything the server holds about one GVP volcano number. */
export interface ApiVolcanoDetail {
  number: number;
  statuses: ApiVolcanoStatus[];
  reports: ApiVolcanoReport[];
}

export interface ApiIssue {
  path: string;
  message: string;
}

export interface ApiError {
  error: string;
  issues?: ApiIssue[];
}

/** The two anomaly rasters a map can draw under its layers. */
export type FieldId = "gravity" | "magnetic";
export type FieldView = "global" | "wc";

/** One rendered raster and the legend that explains it; `/fields/fields.json` lists them. */
export interface FieldRaster {
  field: FieldId;
  view: FieldView;
  /** Path under the web root. */
  src: string;
  width: number;
  height: number;
  units: string;
  /** Ramp stops as [value, "#rrggbb"], ascending. */
  stops: [number, string][];
  /** Values labelled on the ramp. */
  ticks: number[];
  /** True when the stops are histogram-equalised rather than linear. */
  equalised: boolean;
  caption: string;
  source: { name: string; url: string; doi: string | null };
}

export interface FieldsFile {
  generated: string;
  rasters: FieldRaster[];
}

/** Elevations sampled along a section line by `GET /api/relief`. */
export interface ApiRelief {
  /** Spacing of the samples along the line, km. */
  stepKm: number;
  /** Elevation at each sample, metres above sea level (negative below). */
  metres: number[];
}

/** The newest value of one space weather series and where it came from. */
export interface ApiSpaceReading {
  time: string;
  value: number;
  source: string;
}
export type ApiSpaceFlare = Json<SpaceFlare>;
export type ApiSpaceAlert = Json<SpaceAlert>;
export type ApiSpaceScales = Json<SpaceScales>;

/** `GET /api/space/now`: the latest reading per series, the scales rows around today and the newest events. */
export interface ApiSpaceNow {
  generatedAt: string;
  latest: Record<SpaceSeries, ApiSpaceReading | null>;
  /** Yesterday and today observed, then the three predicted days, by day. */
  scales: ApiSpaceScales[];
  latestFlare: ApiSpaceFlare | null;
  latestAlert: ApiSpaceAlert | null;
}

/** `GET /api/space/window?from=&to=`: samples thinned to one shared bucket, with the events inside. */
export interface ApiSpaceWindow {
  from: string;
  to: string;
  /** Seconds per bucket when thinned; null when the rows came back raw. */
  bucketSeconds: number | null;
  /** Per series, `[epoch ms, value]` ascending. */
  samples: Record<SpaceSeries, [number, number][]>;
  /** When the earliest GFZ Kp row still marked preliminary begins, or null when none is. */
  preliminaryKpFrom: string | null;
  flares: ApiSpaceFlare[];
  alerts: ApiSpaceAlert[];
  scales: ApiSpaceScales[];
}

export type ApiAuroraFrameMeta = Json<AuroraFrameMeta>;

/** One frame with its grid: the base64 encoding of the `AURORA_CELLS` bytes, longitude-major. */
export interface ApiAuroraFrame extends ApiAuroraFrameMeta {
  grid: string;
}

/** The frames in store, newest last, without their grids. */
export interface ApiAuroraIndex {
  generatedAt: string;
  frames: ApiAuroraFrameMeta[];
}

/** The seven Sun frames the server holds, in strip order, with their upstream times. */
export interface ApiSunFrames {
  generatedAt: string;
  frames: Json<SunFrameMeta>[];
}

/** `GET /api/events/:id/shakemap`: the preferred ShakeMap's MMI grid. */
export type ApiShakeMap = Json<ShakeMap>;

/** `GET /api/space/sun/:key/movie`: a generated movie's build state, polled until ready. */
export type ApiSunMovie = Json<GeneratedMovie>;
