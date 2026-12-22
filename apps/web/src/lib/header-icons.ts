/**
 * The compact header's glyphs (docs/superpowers/specs/2026-12-22-compact-header-design.md): each a
 * list of shapes on a 24 × 24 grid, stroked in the button's colour. `solid` shapes are filled
 * instead; `knock` draws in the panel colour, over a solid shape; `faint` is a lighter line.
 */
export type IconName =
  | "active"
  | "earthquakes"
  | "volcanoes"
  | "space"
  | "manual"
  | "marks"
  | "global"
  | "westcoast"
  | "custom"
  | "more"
  | "add";

export type IconShape =
  | { kind: "path"; d: string; solid?: boolean; faint?: boolean }
  | { kind: "circle"; r: number; solid?: boolean; knock?: boolean };

export const HEADER_ICONS: Record<IconName, readonly IconShape[]> = {
  // a disk with the Americas in solid fill
  active: [
    { kind: "circle", r: 8.5 },
    {
      kind: "path",
      solid: true,
      d: "M6.4 6.6c1.4-.9 3.1-1.3 4.6-.9.8.2.9 1.1.3 1.6-.7.6-.4 1.5.5 1.7 1 .2 1.2 1.2.6 2-.5.6-1.4.7-1.8 1.4-.3.6.4 1.1 1 1.2 1.2.3 2 1.2 1.9 2.4-.1 1.3-.8 2.5-1.6 3.4-.4.4-1 .1-1-.4.1-1.2-.4-2.3-1.2-3.1-.6-.6-.4-1.5-.9-2.1-.6-.7-1.7-.7-2.3-1.4-.6-.8-.4-1.9-.9-2.7z",
    },
  ],
  // a seismograph strip: quiet trace, a burst, coda
  earthquakes: [
    { kind: "path", d: "M2 13h3l1-1 1 2 1-4 1.2 7 1.3-11 1.4 13 1.3-9 1.1 6 1-3 1 1.5h4.7" },
    { kind: "path", d: "M2 20h20", faint: true },
  ],
  // an erupting cone: ash column and bombs
  volcanoes: [
    { kind: "path", d: "M3 20l5.5-8h7L21 20z" },
    { kind: "path", d: "M10 12c-.5-2.4 1-3.2 2-4.2 1 1 2.5 1.8 2 4.2" },
    { kind: "path", d: "M8.5 6.5l-1.2-1.2M15.5 6.5l1.2-1.2M12 5V3" },
  ],
  // LASCO C2: occulting disk, the Sun's limb drawn on it, coronal streamers
  space: [
    { kind: "circle", r: 4.2, solid: true },
    { kind: "circle", r: 2, knock: true },
    {
      kind: "path",
      d: "M12 7.8V2.5M12 16.2v5.3M7.8 12H3M16.2 12h5.2M9 9L5.4 5.4M15 15l3.2 3.2M15 9l2.6-2.6",
    },
  ],
  // a field notebook: spiral binding, torn fore-edge
  manual: [
    {
      kind: "path",
      d: "M6 3h10.5l1 1.6-.8 1.4 1 1.5-.8 1.4 1 1.5-.8 1.5 1 1.4-.8 1.5 1 1.4-.9 1.4.9 1.4L18 20H6z",
    },
    { kind: "path", d: "M6 6H4.5M6 10H4.5M6 14H4.5M6 18H4.5" },
    { kind: "path", d: "M9 8h5M9 11h4" },
  ],
  // a bookmark ribbon
  marks: [{ kind: "path", d: "M7 3.5h10v17l-5-4-5 4z" }],
  // the flattened Earth: an equal-area outline with its graticule
  global: [
    { kind: "path", d: "M3 12c0-4 4-7 9-7s9 3 9 7-4 7-9 7-9-3-9-7z" },
    { kind: "path", d: "M3.2 12h17.6M4.6 8.4h14.8M4.6 15.6h14.8" },
    {
      kind: "path",
      d: "M12 5v14M8 5.6c-1.3 4-1.3 8.8 0 12.8M16 5.6c1.3 4 1.3 8.8 0 12.8",
      faint: true,
    },
  ],
  // the US West Coast: Cape Flattery to the border, the Mendocino bend, Point Conception
  westcoast: [
    {
      kind: "path",
      d: "M8 2.5l1.2 1.3-.3 2.4.8 2.2-.4 2.5.2 1.6-1 .9.8 1.4 1.3 1.1.4 1.8 1.6 1.4 2.4 1.2 1.3 1.9",
    },
    { kind: "path", d: "M14 4v16M14 4h6", faint: true },
  ],
  // a reader's own region: a box with a pencil
  custom: [
    { kind: "path", d: "M4 9V4h5M20 9V4h-5M4 15v5h5", faint: true },
    { kind: "path", d: "M13.5 19.5l6.2-6.2 1.6 1.6-6.2 6.2H13.5z" },
  ],
  more: [{ kind: "path", d: "M7 10l5 5 5-5" }],
  add: [{ kind: "path", d: "M12 5v14M5 12h14" }],
};

/** The built-in regions' glyphs, by region id; another built-in region keeps its words. */
export const REGION_ICONS: Readonly<Partial<Record<string, IconName>>> = {
  global: "global",
  wc: "westcoast",
};

/**
 * A reader's region in three letters or fewer: the first three letters of a one-word name, the
 * initials of up to three words otherwise, upper-cased with the name's own letters.
 */
export function shortName(name: string): string {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter((w) => w !== "");
  const letters =
    words.length > 1
      ? words.slice(0, 3).map((w) => graphemes(w).slice(0, 1).join(""))
      : graphemes(words.join("")).slice(0, 3);
  return letters.join("").toLocaleUpperCase();
}

/** A word's user-perceived characters, so a letter with a combining accent stays one. */
const graphemes = (s: string): string[] =>
  Array.from(
    new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s),
    (g) => g.segment,
  );
