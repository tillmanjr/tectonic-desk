import type {
  ApiEvent,
  ApiRegion,
  ApiSpaceNow,
  ApiVolcanoStatus,
  SpaceSeries,
} from "@tectonic/shared";
import { computed, inject, ref, type ComputedRef, type InjectionKey } from "vue";
import type { Clock } from "./clock.js";
import { CATALOG, CLOCK, SELECT, SELECT_VOLCANO, SPACE, useInjected, VOLCANOES } from "./keys.js";
import { ago, fmtMag, placeOf } from "./format.js";
import type { SettingsStore } from "./settings.js";
import { alertTitle, fmtValue, xrayClass } from "./space-format.js";
import { majorEvents, summary } from "./stats.js";
import { aviationColor, statusLabel, type VolcanoSummary } from "./volcanoes.js";

/**
 * Hiding the summary (docs/superpowers/specs/2026-12-22-summary-fold-design.md): one switch folds
 * every page's tiles and card bands into a line of figures. `summaryHiddenAt` in the settings is
 * when; an item whose own time is later arrived while hidden.
 */
export interface SummaryFold {
  /** Whether the page leaves its tiles and card bands out; never while a tour runs. */
  hidden: ComputedRef<boolean>;
  hide: () => void;
  show: () => void;
  /** Hidden: the item came after the hide. Shown: it came while the summary was last hidden. */
  isNew: (iso: string) => boolean;
}

export const SUMMARY: InjectionKey<SummaryFold> = Symbol("summary");

export function createSummaryFold(
  settings: SettingsStore,
  clock: Clock,
  touring: () => boolean,
): SummaryFold {
  const at = computed(() => settings.current.value.summaryHiddenAt);
  /** The last hidden spell, kept from a show until the next hide so its arrivals stay outlined. */
  const spell = ref<{ from: number; to: number } | null>(null);
  const write = (summaryHiddenAt: string | null): void => {
    settings.set({ ...settings.current.value, summaryHiddenAt });
  };
  return {
    hidden: computed(() => at.value !== null && !touring()),
    hide: () => {
      spell.value = null;
      write(clock.now.value.toISOString());
    },
    show: () => {
      if (at.value !== null) {
        spell.value = { from: Date.parse(at.value), to: clock.now.value.getTime() };
      }
      write(null);
    },
    isNew: (iso) => {
      const t = Date.parse(iso);
      if (at.value !== null) return t > Date.parse(at.value);
      const s = spell.value;
      return s !== null && t > s.from && t <= s.to;
    },
  };
}

/** For a card: whether its item arrived while the summary was hidden; false outside the app. */
export function useIsNew(): (iso: string) => boolean {
  const fold = inject(SUMMARY, null);
  return (iso) => fold?.isNew(iso) ?? false;
}

/** One piece of the folded line, coloured by its dataset. */
export interface LinePart {
  kind: "earthquakes" | "volcanoes" | "space";
  text: string;
}

/** Something that arrived while hidden: a chip that leads the line. */
export interface Arrival {
  key: string;
  at: string;
  text: string;
  /** The left edge's colour, as the card's. */
  colour: string;
  open(): void;
}

export function quakeLine(events: ApiEvent[], region: ApiRegion, now: Date): LinePart {
  const s = summary(events, now);
  const largest =
    s.largest === null ? "" : ` · largest M${fmtMag(s.largest.mag)} ${placeOf(s.largest.e)}`;
  const major = majorEvents(events, region).length;
  const majorWord = region.id === "global" ? "major" : "largest shown";
  return {
    kind: "earthquakes",
    text: `${String(s.count)} ${s.count === 1 ? "event" : "events"}${largest} · ${String(major)} ${majorWord}`,
  };
}

export function volcanoLine(s: VolcanoSummary): LinePart {
  const highest = s.highestUs === null ? "" : ` (${s.highestUs})`;
  const last =
    s.newThisWeek !== null
      ? `new activity ${String(s.newThisWeek)}`
      : `status changes ${String(s.changes7d)}`;
  return {
    kind: "volcanoes",
    text: `USGS elevated ${String(s.elevatedUs)}${highest} · GeoNet ${String(s.geonetActive)} · ${last}`,
  };
}

export function spaceLine(now: ApiSpaceNow | null, alerts: number): LinePart {
  const latest = (s: SpaceSeries): number | null => now?.latest[s]?.value ?? null;
  const parts: string[] = [];
  const kp = latest("kp_1m");
  const bz = latest("bz_gsm");
  const speed = latest("speed");
  const xray = latest("xray_long");
  if (kp !== null) parts.push(`Kp ${fmtValue(kp, 2)}`);
  if (bz !== null) parts.push(`Bz ${fmtValue(bz, 1)} nT`);
  if (speed !== null) parts.push(`${String(Math.round(speed))} km/s`);
  if (xray !== null) parts.push(`X-ray ${xrayClass(xray)}`);
  parts.push(`${String(alerts)} ${alerts === 1 ? "alert" : "alerts"}`);
  return { kind: "space", text: parts.join(" · ") };
}

export function quakeArrivals(
  events: ApiEvent[],
  region: ApiRegion,
  now: Date,
  isNew: (iso: string) => boolean,
  select: (id: string) => void,
): Arrival[] {
  return majorEvents(events, region)
    .filter((e) => isNew(e.time))
    .map((e) => ({
      key: `q:${e.id}`,
      at: e.time,
      text: `M${fmtMag(e.mag)} · ${placeOf(e)} · ${ago(e.time, now)} ago`,
      colour: e.alert === null ? "var(--line)" : `var(--sev-${e.alert})`,
      open: () => {
        select(e.id);
      },
    }));
}

export function volcanoArrivals(
  statuses: readonly { status: ApiVolcanoStatus; volcano: { number: number } | null }[],
  now: Date,
  isNew: (iso: string) => boolean,
  selectVolcano: (n: number) => void,
): Arrival[] {
  return statuses
    .filter((a) => isNew(a.status.levelSince))
    .map(({ status, volcano }) => ({
      key: `v:${status.source}:${status.key}`,
      at: status.levelSince,
      text: `${status.name} · ${statusLabel(status)} · ${ago(status.levelSince, now)} ago`,
      colour: aviationColor(status.color),
      open: () => {
        if (volcano !== null) selectVolcano(volcano.number);
      },
    }));
}

/** Newest first. */
export const byNewest = (a: Arrival, b: Arrival): number => Date.parse(b.at) - Date.parse(a.at);

/** A page's part of the folded line and its arrivals. */
export interface SummaryParts {
  line: ComputedRef<LinePart[]>;
  arrivals: ComputedRef<Arrival[]>;
}

export function useQuakeSummary(): SummaryParts {
  const catalog = useInjected(CATALOG);
  const clock = useInjected(CLOCK);
  const select = useInjected(SELECT);
  const fold = useInjected(SUMMARY);
  return {
    line: computed(() => [
      quakeLine(catalog.events.value, catalog.requireRegion(), clock.now.value),
    ]),
    arrivals: computed(() =>
      quakeArrivals(
        catalog.events.value,
        catalog.requireRegion(),
        clock.now.value,
        fold.isNew,
        select,
      ),
    ),
  };
}

export function useVolcanoSummary(): SummaryParts {
  const store = useInjected(VOLCANOES);
  const clock = useInjected(CLOCK);
  const selectVolcano = useInjected(SELECT_VOLCANO);
  const fold = useInjected(SUMMARY);
  return {
    line: computed(() => [volcanoLine(store.summary.value)]),
    arrivals: computed(() =>
      volcanoArrivals(store.attention.value, clock.now.value, fold.isNew, selectVolcano),
    ),
  };
}

export function useSpaceSummary(): SummaryParts {
  const store = useInjected(SPACE);
  const clock = useInjected(CLOCK);
  const fold = useInjected(SUMMARY);
  const alerts = computed(() => store.window.value?.alerts ?? []);
  return {
    line: computed(() => [spaceLine(store.now.value, alerts.value.length)]),
    arrivals: computed(() =>
      alerts.value
        .filter((a) => fold.isNew(a.issueTime))
        .map((a) => ({
          key: `s:${a.productId}${a.issueTime}`,
          at: a.issueTime,
          text: `${alertTitle(a.message)} · ${ago(a.issueTime, clock.now.value)} ago`,
          colour: "var(--accent)",
          open: () => {
            fold.show();
          },
        })),
    ),
  };
}
