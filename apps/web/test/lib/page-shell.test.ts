// Layout reserve (docs/superpowers/specs/2026-12-16-layout-reserve-design.md), P1, P5-P7.
import { describe, expect, it, vi } from "vitest";
import { pageShell, shellScript } from "../../src/lib/page-shell.js";

/** The skeleton's blocks in order, as their `data-shell` names. */
function blocksOf(html: string): string[] {
  const host = document.createElement("div");
  host.innerHTML = html;
  return [...host.querySelectorAll("[data-shell]")].map((e) => e.getAttribute("data-shell") ?? "");
}

const host = (html: string): HTMLElement => {
  const d = document.createElement("div");
  d.innerHTML = html;
  return d;
};

describe("page shell", () => {
  it("P1: lists each page's blocks in the order the page renders them", () => {
    expect(blocksOf(pageShell("/earthquakes", null))).toEqual([
      "sumbar",
      "stats-earthquakes",
      "cards-earthquakes",
      "refine-earthquakes",
      "map",
      "analysis-earthquakes",
    ]);
    expect(blocksOf(pageShell("/volcanoes/wc", null))).toEqual([
      "sumbar",
      "stats-volcanoes",
      "cards-volcanoes",
      "refine-volcanoes",
      "map",
      "analysis-volcanoes",
    ]);
    const active = [
      "sumbar",
      "stats-earthquakes",
      "stats-volcanoes",
      "cards-earthquakes",
      "cards-volcanoes",
      "refine-earthquakes",
      "refine-volcanoes",
      "map",
      "analysis-earthquakes",
      "analysis-volcanoes",
    ];
    expect(blocksOf(pageShell("/active", null))).toEqual(active);
    expect(blocksOf(pageShell("/", null))).toEqual(active);
    // Unknown or deeper paths open Active Earth, as the router's catch-all does.
    expect(blocksOf(pageShell("/a/b/c", null))).toEqual(active);
    expect(blocksOf(pageShell("/wc/extra", null))).toEqual(active);
    // A bare region opens the earthquakes page.
    expect(blocksOf(pageShell("/wc", null))[1]).toBe("stats-earthquakes");
  });

  it("F5: with the summary hidden, only its switch is reserved above the refine bars", () => {
    const hidden = JSON.stringify({ summaryHiddenAt: "2026-12-22T00:00:00.000Z" });
    expect(blocksOf(pageShell("/earthquakes", hidden)).slice(0, 2)).toEqual([
      "sumbar",
      "refine-earthquakes",
    ]);
    expect(blocksOf(pageShell("/active", hidden)).slice(0, 3)).toEqual([
      "sumbar",
      "refine-earthquakes",
      "refine-volcanoes",
    ]);
    // shown (null) or unreadable, the summary is reserved
    expect(blocksOf(pageShell("/volcanoes", JSON.stringify({ summaryHiddenAt: null })))[1]).toBe(
      "stats-volcanoes",
    );
  });

  it("P5: reserves the stored card rows, else the defaults (3 alone, 1 combined)", () => {
    const rows = (html: string, which: string) =>
      host(html).querySelectorAll(`[data-shell="${which}"] .phrow`).length;
    expect(rows(pageShell("/earthquakes", null), "cards-earthquakes")).toBe(3);
    expect(rows(pageShell("/active", null), "cards-volcanoes")).toBe(1);
    const stored = JSON.stringify({ cardRows: { alone: 2, combined: 4 } });
    expect(rows(pageShell("/volcanoes", stored), "cards-volcanoes")).toBe(2);
    expect(rows(pageShell("/active", stored), "cards-earthquakes")).toBe(4);
    for (const bad of ["{", "null", '{"cardRows":{"alone":-1,"combined":"x"}}', '{"cardRows":7}']) {
      expect(rows(pageShell("/earthquakes", bad), "cards-earthquakes")).toBe(3);
    }
    // The same bounds as Settings (1 to 20 rows): outside them, the default.
    expect(rows(pageShell("/earthquakes", '{"cardRows":{"alone":99}}'), "cards-earthquakes")).toBe(
      3,
    );
    expect(rows(pageShell("/earthquakes", '{"cardRows":{"alone":20}}'), "cards-earthquakes")).toBe(
      20,
    );
  });

  it("P5: frames the map at the global or a regional aspect, from the route", () => {
    const aspect = (path: string) =>
      host(pageShell(path, null)).querySelector<HTMLElement>(".phmap")?.style.aspectRatio;
    expect(aspect("/earthquakes")).toBe("1000 / 520");
    expect(aspect("/active/global")).toBe("1000 / 520");
    expect(aspect("/earthquakes/wc")).toBe("1000 / 700");
  });

  it("P5: has no skeleton for the other pages, and a framed shell with the title for the static page", () => {
    expect(pageShell("/space", null)).toBe("");
    expect(pageShell("/manual", null)).toBe("");
    const framed = host(pageShell("/space", null, true));
    expect(framed.querySelector(".wrap .topbar h1")?.textContent).toContain("Tectonic Desk");
    expect(framed.querySelectorAll("[data-shell]")).toHaveLength(0);
    const page = host(pageShell("/earthquakes", null, true));
    expect(page.querySelectorAll(".wrap > [data-shell]")).toHaveLength(6);
    expect(page.querySelector(".wrap > footer.foot")).not.toBeNull();
  });

  it("P6: is self-contained, so its source inlined into index.html gives the same HTML", () => {
    // eslint-disable-next-line @typescript-eslint/no-implied-eval -- runs the source index.html inlines, the point of P6
    const load = new Function(`return (${pageShell.toString()});`);
    const inlined: typeof pageShell = load();
    const stored = JSON.stringify({ cardRows: { alone: 1, combined: 2 } });
    for (const path of ["/", "/earthquakes", "/volcanoes/wc", "/active", "/space"]) {
      for (const framed of [false, true]) {
        expect(inlined(path, stored, framed)).toBe(pageShell(path, stored, framed));
      }
    }
  });

  it("P5 P6: the static script fills an empty #app with the route's framed shell and stored rows", () => {
    // eslint-disable-next-line @typescript-eslint/no-implied-eval -- runs the script index.html loads, the point of P5
    const run = new Function(shellScript());
    const stored = JSON.stringify({ cardRows: { alone: 2, combined: 1 } });
    localStorage.setItem("tectonic.settings", stored);
    window.history.replaceState(null, "", "/volcanoes/wc");
    document.body.innerHTML = '<div id="app"></div>';
    run();
    expect(document.getElementById("app")?.innerHTML).toBe(
      pageShell("/volcanoes/wc", stored, true),
    );
    expect(document.querySelectorAll('[data-shell="cards-volcanoes"] .phrow')).toHaveLength(2);

    // Content already there (a mounted app) is left alone.
    document.body.innerHTML = '<div id="app"><p>mounted</p></div>';
    run();
    expect(document.getElementById("app")?.innerHTML).toBe("<p>mounted</p>");

    // Unreadable storage (private mode) falls back to the defaults.
    vi.spyOn(localStorage, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    document.body.innerHTML = '<div id="app"></div>';
    run();
    expect(document.querySelectorAll('[data-shell="cards-volcanoes"] .phrow')).toHaveLength(3);
    // No #app at all: nothing to do.
    document.body.innerHTML = "";
    expect(() => {
      run();
    }).not.toThrow();
    vi.restoreAllMocks();
    localStorage.clear();
    window.history.replaceState(null, "", "/");
  });

  it("P7: every block is hidden from assistive technology and carries no controls", () => {
    const h = host(pageShell("/active", null, true));
    for (const b of h.querySelectorAll("[data-shell]")) {
      expect(b.getAttribute("aria-hidden")).toBe("true");
    }
    expect(h.querySelectorAll("button, a, input, select, [tabindex], [title]")).toHaveLength(0);
  });
});
