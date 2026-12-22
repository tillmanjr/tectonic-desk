// Summary fold (docs/superpowers/specs/2026-12-22-summary-fold-design.md): F6c and F7, and the
// line builders' edge cases; the rest is in test/acceptance/summary-fold.test.ts.
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { defineComponent, h, provide, ref } from "vue";
import { createClock } from "../../src/lib/clock.js";
import { createSettings } from "../../src/lib/settings.js";
import {
  createSummaryFold,
  quakeArrivals,
  quakeLine,
  spaceLine,
  SUMMARY,
  useIsNew,
  volcanoArrivals,
  volcanoLine,
} from "../../src/lib/summary-fold.js";
import { event, GLOBAL, WC } from "../support/events.js";
import { spaceNow } from "../support/space.js";
import { status } from "../support/volcanoes.js";

const T = (s: string) => new Date(s);

function fold(touring = () => false) {
  const now = ref(T("2026-10-13T12:00:00Z"));
  const clock = { ...createClock(1e9), now };
  const settings = createSettings(null);
  return { f: createSummaryFold(settings, clock, touring), settings, now };
}

describe("summary fold", () => {
  it("F6c: new is by the item's own time, so an item that leaves the list leaves the count", () => {
    const { f, settings, now } = fold();
    expect(f.isNew("2026-10-13T11:00:00Z")).toBe(false);
    f.hide();
    expect(settings.current.value.summaryHiddenAt).toBe("2026-10-13T12:00:00.000Z");
    expect(f.isNew("2026-10-13T11:59:00Z")).toBe(false);
    expect(f.isNew("2026-10-13T12:01:00Z")).toBe(true);
    now.value = T("2026-10-13T13:00:00Z");
    f.show();
    // the spell's arrivals stay new until the next hide; later ones are not
    expect(f.isNew("2026-10-13T12:01:00Z")).toBe(true);
    expect(f.isNew("2026-10-13T13:30:00Z")).toBe(false);
    f.hide();
    f.show();
    expect(f.isNew("2026-10-13T12:01:00Z")).toBe(false);
    // shown without a hide first, nothing is new
    const g = fold().f;
    g.show();
    expect(g.isNew("2026-10-13T12:01:00Z")).toBe(false);
  });

  it("F7: a running tour shows the summary without changing the setting", () => {
    let touring = false;
    const { f, settings } = fold(() => touring);
    f.hide();
    expect(f.hidden.value).toBe(true);
    touring = true;
    const g = createSummaryFold(settings, createClock(1e9), () => touring);
    expect(g.hidden.value).toBe(false);
    expect(settings.current.value.summaryHiddenAt).not.toBeNull();
  });

  it("useIsNew answers false outside the app, and asks the fold inside it", () => {
    const got: { outside?: (iso: string) => boolean; inside?: (iso: string) => boolean } = {};
    mount(defineComponent({ setup: () => ((got.outside = useIsNew()), () => h("i")) }));
    expect(got.outside?.("2030-01-01T00:00:00Z")).toBe(false);
    const { f } = fold();
    f.hide();
    const Child = defineComponent({ setup: () => ((got.inside = useIsNew()), () => h("i")) });
    mount(defineComponent({ setup: () => (provide(SUMMARY, f), () => h(Child)) }));
    expect(got.inside?.("2030-01-01T00:00:00Z")).toBe(true);
  });

  it("F8: the lines say what each page holds, and cope with nothing", () => {
    const now = T("2026-10-13T12:00:00Z");
    expect(quakeLine([], GLOBAL, now).text).toBe("0 events · 0 major");
    expect(quakeLine([event({ mag: 4.1 })], WC, now).text).toBe(
      "1 event · largest M4.1 122 km W of Neiafu, Tonga · 1 largest shown",
    );
    const base = {
      elevatedUs: 0,
      highestUs: null,
      geonetActive: 0,
      continuingInView: 0,
      newThisWeek: null,
      reportWeek: null,
      reportStale: false,
      changes7d: 2,
    };
    expect(volcanoLine(base).text).toBe("USGS elevated 0 · GeoNet 0 · status changes 2");
    expect(spaceLine(null, 1).text).toBe("1 alert");
    expect(spaceLine(spaceNow(), 2).text).toBe(
      "Kp 3.67 · Bz -6.2 nT · 612 km/s · X-ray C4.2 · 2 alerts",
    );
  });

  it("arrivals without an alert colour or a mapped volcano still show, and open nothing they cannot", () => {
    const now = T("2026-10-13T12:00:00Z");
    const picked: string[] = [];
    const [q] = quakeArrivals(
      [event({ mag: 6.2 })],
      GLOBAL,
      now,
      () => true,
      (id) => picked.push(id),
    );
    expect(q?.colour).toBe("var(--line)");
    q?.open();
    expect(picked).toEqual(["us1"]);
    const volcs: number[] = [];
    const [v] = volcanoArrivals(
      [{ status: status(), volcano: null }],
      now,
      () => true,
      (n) => volcs.push(n),
    );
    v?.open();
    expect(volcs).toEqual([]);
  });
});
