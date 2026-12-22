import { ref, type Ref } from "vue";
import type { GlossaryOpen } from "./glossary.js";

export interface Settings {
  /** Rows of major-event and volcano cards shown before "… N more": alone on a page, or with the other dataset. */
  cardRows: { alone: number; combined: number };
  /** Whether the parts of the desk carry their ◆ deep-dive marks. */
  diveMarks: boolean;
  /** How the event panel draws its beachball: the flat equal-area plot, or as the inside of a bowl. */
  beachball: BeachballView;
  /** Whether terms the glossary explains carry a faint dotted underline. */
  glossaryUnderlines: boolean;
  /** What opens a linked term's glossary entry; off leaves its hint alone. */
  glossaryOpen: GlossaryOpen;
  /** Whether selecting an event or a volcano pans and zooms the map to it; off leaves the view where the reader put it. */
  autoZoom: boolean;
  /** Whether a selected event's or volcano's side panel shows over a map in theater mode. */
  theaterDetails: boolean;
  /** Whether the header's page, region, Marks and Field manual buttons read in words or show icons. */
  headerButtons: HeaderButtons;
  /** When the reader hid the tiles and card bands; null while they show (summary fold design). */
  summaryHiddenAt: string | null;
  /** Settings → Labs: experimental features, each off until the reader turns it on. */
  labs: { customRegions: boolean };
}

export type HeaderButtons = "words" | "icons";

export type BeachballView = "flat" | "bowl";

export const DEFAULT_SETTINGS: Settings = {
  cardRows: { alone: 3, combined: 1 },
  diveMarks: true,
  beachball: "flat",
  glossaryUnderlines: true,
  glossaryOpen: "dblclick",
  autoZoom: true,
  theaterDetails: true,
  headerButtons: "words",
  summaryHiddenAt: null,
  labs: { customRegions: false },
};
const OPENS: readonly GlossaryOpen[] = ["dblclick", "click", "off"];
const isOpen = (v: unknown): v is GlossaryOpen => OPENS.some((o) => o === v);
export const SETTINGS_KEY = "tectonic.settings";
const MAX_ROWS = 20;

type StorageLike = Pick<Storage, "getItem" | "setItem">;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const rowsOr = (v: unknown, fallback: number): number =>
  typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= MAX_ROWS ? v : fallback;

/** Settings from their stored JSON; each field falls back on its own when missing or malformed. */
export function parseSettings(raw: string | null): Settings {
  let parsed: unknown = null;
  if (raw !== null) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
  }
  const root = isRecord(parsed) ? parsed : {};
  const cr = isRecord(root.cardRows) ? root.cardRows : {};
  const labs = isRecord(root.labs) ? root.labs : {};
  return {
    cardRows: {
      alone: rowsOr(cr.alone, DEFAULT_SETTINGS.cardRows.alone),
      combined: rowsOr(cr.combined, DEFAULT_SETTINGS.cardRows.combined),
    },
    diveMarks: typeof root.diveMarks === "boolean" ? root.diveMarks : DEFAULT_SETTINGS.diveMarks,
    beachball: root.beachball === "bowl" ? "bowl" : DEFAULT_SETTINGS.beachball,
    glossaryUnderlines:
      typeof root.glossaryUnderlines === "boolean"
        ? root.glossaryUnderlines
        : DEFAULT_SETTINGS.glossaryUnderlines,
    glossaryOpen: isOpen(root.glossaryOpen) ? root.glossaryOpen : DEFAULT_SETTINGS.glossaryOpen,
    autoZoom: typeof root.autoZoom === "boolean" ? root.autoZoom : DEFAULT_SETTINGS.autoZoom,
    theaterDetails:
      typeof root.theaterDetails === "boolean"
        ? root.theaterDetails
        : DEFAULT_SETTINGS.theaterDetails,
    headerButtons: root.headerButtons === "icons" ? "icons" : DEFAULT_SETTINGS.headerButtons,
    summaryHiddenAt:
      typeof root.summaryHiddenAt === "string" && !Number.isNaN(Date.parse(root.summaryHiddenAt))
        ? root.summaryHiddenAt
        : DEFAULT_SETTINGS.summaryHiddenAt,
    labs: { customRegions: labs.customRegions === true },
  };
}

export interface SettingsStore {
  current: Readonly<Ref<Settings>>;
  set(next: Settings): void;
}

function readRaw(storage: StorageLike | null): string | null {
  try {
    return storage?.getItem(SETTINGS_KEY) ?? null;
  } catch {
    return null;
  }
}

/** Reader-tunable settings, persisted in localStorage; the ◆ marks, beachball, auto-zoom, theater and glossary switches are in the settings menu. */
export function createSettings(storage: StorageLike | null = localStorage): SettingsStore {
  const current = ref<Settings>(parseSettings(readRaw(storage)));
  return {
    current,
    set(next) {
      current.value = next;
      try {
        storage?.setItem(SETTINGS_KEY, JSON.stringify(next));
      } catch {
        // storage full or disabled; the change still applies for this page
      }
    },
  };
}
