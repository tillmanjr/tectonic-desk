import { SETTINGS_KEY } from "./settings.js";

/**
 * The script `index.html` loads before the bundle (layout reserve design): it fills an empty
 * `#app` with the route's framed shell. A same-origin file, because the site's CSP allows no
 * inline script; `vite.config.ts` emits it.
 */
export function shellScript(): string {
  return (
    '(function(){var app=document.getElementById("app");' +
    "if(app===null||app.childElementCount>0)return;var s=null;" +
    `try{s=localStorage.getItem(${JSON.stringify(SETTINGS_KEY)})}catch(e){}` +
    `app.innerHTML=(${pageShell.toString()})(location.pathname,s,true);})();`
  );
}

/**
 * The skeleton a page shows before its data arrives (layout reserve design): its blocks in order,
 * in the real classes so the stylesheet sizes them at every breakpoint, each `aria-hidden` and
 * empty of controls. An empty string for a page without one (Space, the field manual).
 *
 * `stored` is the raw `tectonic.settings` JSON, read for the card rows and whether the summary
 * is hidden. `framed` wraps the blocks
 * in the page frame (top bar with the title, footer) for `index.html`, which paints it before the
 * bundle runs.
 *
 * This function must refer to nothing outside its own body: `vite.config.ts` inlines its source
 * into `index.html`, and a test runs that source against this import.
 */
export function pageShell(path: string, stored: string | null, framed = false): string {
  const PAGES = ["earthquakes", "volcanoes", "active"];
  // The router's paths: `/` and anything unknown open Active Earth, a bare `/:region` the earthquakes page.
  const parts = path.split("/").filter((s) => s.length > 0);
  const first = parts.at(0) ?? "active";
  const second = parts.at(1);
  let page: string | null = "active";
  let regional = false;
  if (parts.length === 1 && (first === "space" || first === "manual")) page = null;
  else if (parts.length === 1 && !PAGES.includes(first)) {
    page = "earthquakes";
    regional = first !== "global";
  } else if (parts.length <= 2 && PAGES.includes(first)) {
    page = first;
    regional = second !== undefined && second !== "global";
  }

  // The same bounds and defaults as Settings' card rows.
  let alone = 3;
  let combined = 1;
  // The summary fold: hidden, the tiles and card rows give way to the one line.
  let folded = false;
  try {
    const root: unknown = JSON.parse(stored ?? "null");
    folded =
      typeof root === "object" &&
      root !== null &&
      "summaryHiddenAt" in root &&
      typeof root.summaryHiddenAt === "string";
    const rows: unknown =
      typeof root === "object" && root !== null && "cardRows" in root ? root.cardRows : null;
    const ok = (v: unknown): v is number =>
      typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 20;
    if (typeof rows === "object" && rows !== null) {
      if ("alone" in rows && ok(rows.alone)) alone = rows.alone;
      if ("combined" in rows && ok(rows.combined)) combined = rows.combined;
    }
  } catch {
    // Unreadable settings: the defaults.
  }

  const hidden = (name: string, cls: string, inner: string): string =>
    `<section class="${cls}" data-shell="${name}" aria-hidden="true">${inner}</section>`;
  const group = (name: string, inner: string): string =>
    `<div class="phgroup" data-shell="${name}" aria-hidden="true">${inner}</div>`;
  const line = (cls: string): string => `<div class="${cls}">&nbsp;</div>`;
  const label = '<p class="sectionlabel">&nbsp;</p>';

  const stats = (ds: string): string =>
    hidden(
      `stats-${ds}`,
      `stats ${ds} ph`,
      `<div class="stat">${line("k")}${line("v num")}${line("s")}</div>`.repeat(4),
    );
  const cards = (ds: string, n: number): string =>
    group(
      `cards-${ds}`,
      `${label}<section class="major ph">${`<div class="phrow ${ds}"></div>`.repeat(n)}</section>`,
    );
  const refine = (ds: string): string => hidden(`refine-${ds}`, `filters refine ${ds} ph`, "");
  const map = (): string =>
    hidden(
      "map",
      "mapcard ph",
      `<div class="maptools"></div><div class="phmap" style="aspect-ratio: 1000 / ${String(regional ? 700 : 520)}"></div><div class="legend"></div>`,
    );
  const analysis = (ds: string, labelled: boolean): string =>
    group(
      `analysis-${ds}`,
      `${labelled ? label : ""}<section class="grid2 ph ${ds}"><div class="panel"></div><div class="panel"></div></section>`,
    );

  const sumbar = `<div class="sumbar ph" data-shell="sumbar" aria-hidden="true"><span class="sumbtn">&nbsp;</span></div>`;
  let blocks = "";
  if (page === "earthquakes" || page === "volcanoes") {
    const summary = folded ? "" : stats(page) + cards(page, alone);
    blocks = sumbar + summary + refine(page) + map() + analysis(page, false);
  } else if (page === "active") {
    const summary = folded
      ? ""
      : stats("earthquakes") +
        stats("volcanoes") +
        cards("earthquakes", combined) +
        cards("volcanoes", combined);
    blocks =
      sumbar +
      summary +
      refine("earthquakes") +
      refine("volcanoes") +
      map() +
      analysis("earthquakes", true) +
      analysis("volcanoes", true);
  }
  if (!framed) return blocks;
  return (
    '<div class="wrap"><div class="topbar"><header class="oneline"><div class="hdr-left">' +
    "<h1>Tectonic Desk<small>Earthquakes · volcanoes · space weather</small></h1></div></header>" +
    `<div class="status">&nbsp;</div></div>${blocks}<footer class="foot"></footer></div>`
  );
}
