import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";
import { HttpError, registerErrorHandlers } from "./api/errors.js";
import type { Db } from "./db/client.js";
import { loadGeoAssets, type GeoAssets } from "./geo/assets.js";
import { DEFAULT_RELIEF_FILE, loadRelief, RELIEF, type ReliefLayout } from "./geo/relief.js";
import { catalogRoutes } from "./routes/catalog.js";
import { eventRoutes } from "./routes/events.js";
import { geoRoutes } from "./routes/geo.js";
import { healthRoutes } from "./routes/health.js";
import { regionRoutes } from "./routes/regions.js";
import { reliefRoutes } from "./routes/relief.js";
import { runRoutes } from "./routes/runs.js";
import { spaceRoutes } from "./routes/space.js";
import { statusRoutes } from "./routes/status.js";
import { sunRoutes } from "./routes/sun.js";
import { volcanoRoutes } from "./routes/volcanoes.js";
import { createHelioviewerClient } from "./space/helioviewer.js";
import { createSunCache, type SunCache } from "./space/sun.js";
import { createSunMovieCache, type SunMovieCache } from "./space/sun-movies.js";
import { createUsgsClient, type UsgsClient } from "./usgs/client.js";
import { createShakeMapCache, type ShakeMapCache } from "./usgs/shakemap-cache.js";

declare module "fastify" {
  interface FastifyInstance {
    db: Db;
    now: () => Date;
    geo: GeoAssets;
    /** The relief grid for the section profile, or null when the image has none. */
    relief: Int16Array | null;
    reliefLayout: ReliefLayout;
    /** The proxied Sun frames. */
    sun: SunCache;
    /** Generated Sun movies, built by Helioviewer. */
    sunMovies: SunMovieCache;
    /** USGS ShakeMaps read on demand. */
    shakemaps: ShakeMapCache;
    /** USGS, for on-demand detail reads such as an event's depth type. */
    usgs: UsgsClient;
  }
}

export interface RateLimitOptions {
  /** Requests allowed per client address in each window; 0 turns the limiter off. */
  max: number;
  windowMs: number;
}

/** Generous for the dashboard (a client makes a few requests a minute), tight for a scraper. */
export const DEFAULT_RATE_LIMIT: RateLimitOptions = { max: 120, windowMs: 60_000 };

export interface AppOptions {
  db: Db;
  logger?: FastifyServerOptions["logger"];
  rateLimit?: RateLimitOptions;
  /** Take the client address from X-Forwarded-For; set behind nginx, never on a directly exposed port. */
  trustProxy?: boolean;
  /** Clock for default windows and status stamps; injectable for tests. */
  now?: () => Date;
  /** Directory holding the geo JSON files; defaults to apps/server/data/geo. */
  geoDir?: string;
  /** The raw relief grid; defaults to apps/server/data/relief/earth_relief_03m.i16, `null` for none. */
  reliefFile?: string | null;
  /** The grid's layout; tests pass a tiny one. */
  reliefLayout?: ReliefLayout;
  /** The Sun frame cache; defaults to one over the global fetch with a local user agent. */
  sun?: SunCache;
  /** The generated-movie cache; defaults to one over Helioviewer with a local user agent. */
  sunMovies?: SunMovieCache;
  /** USGS; defaults to the public service with a local user agent. */
  usgs?: UsgsClient;
  /** The ShakeMap cache; defaults to one over `usgs`. */
  shakemaps?: ShakeMapCache;
}

/** Builds the Fastify app without listening, so tests can inject requests. */
export function buildApp({
  db,
  logger = false,
  now = () => new Date(),
  geoDir,
  reliefFile = DEFAULT_RELIEF_FILE,
  reliefLayout = RELIEF,
  rateLimit: limit = DEFAULT_RATE_LIMIT,
  trustProxy = false,
  sun = createSunCache({ userAgent: "tectonic-desk/0.0 (+local)" }),
  sunMovies = createSunMovieCache({
    client: createHelioviewerClient({ userAgent: "tectonic-desk/0.0 (+local)" }),
  }),
  usgs = createUsgsClient({
    baseUrl: "https://earthquake.usgs.gov",
    userAgent: "tectonic-desk/0.0 (+local)",
  }),
  shakemaps = createShakeMapCache({ usgs }),
}: AppOptions): FastifyInstance {
  const app = Fastify({ logger, trustProxy });
  app.decorate("db", db);
  app.decorate("now", now);
  app.decorate("geo", loadGeoAssets(geoDir));
  app.decorate("relief", reliefFile === null ? null : loadRelief(reliefFile));
  app.decorate("reliefLayout", reliefLayout);
  app.decorate("sun", sun);
  app.decorate("sunMovies", sunMovies);
  app.decorate("shakemaps", shakemaps);
  app.decorate("usgs", usgs);
  registerErrorHandlers(app);
  if (limit.max > 0) {
    void app.register(rateLimit, {
      max: limit.max,
      timeWindow: limit.windowMs,
      // The plugin throws what this returns; an HttpError renders in the `{ error }` shape.
      errorResponseBuilder: (_request, ctx) =>
        new HttpError(429, `too many requests, retry in ${String(Math.ceil(ctx.ttl / 1000))} s`),
    });
  }
  void app.register(healthRoutes);
  void app.register(regionRoutes);
  void app.register(eventRoutes);
  void app.register(statusRoutes);
  void app.register(runRoutes);
  void app.register(geoRoutes);
  void app.register(reliefRoutes);
  void app.register(volcanoRoutes);
  void app.register(spaceRoutes);
  void app.register(sunRoutes);
  void app.register(catalogRoutes);
  return app;
}
