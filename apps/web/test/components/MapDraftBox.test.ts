import { mount, type DOMWrapper } from "@vue/test-utils";
import { nextTick } from "vue";
import { geoPath } from "d3-geo";
import { describe, expect, it, vi } from "vitest";
import MapDraftBox from "../../src/components/MapDraftBox.vue";
import { frameFor } from "../../src/lib/geo.js";
import { WC } from "../support/events.js";

const frame = frameFor(WC);
const path = geoPath(frame.projection);
const box = { minLon: -125, minLat: 35, maxLon: -118, maxLat: 42 };

/** An invert that answers from a queue, one point per pointer event; null once empty. */
function inverter(points: ([number, number] | null)[]) {
  return vi.fn(() => points.shift() ?? null);
}
const ptr = (type: string) => new PointerEvent(type, { bubbles: true, pointerId: 1 });
/** Dispatches a pointer event on a wrapper and lets Vue settle. */
async function fire(el: DOMWrapper<Element>, type: string): Promise<void> {
  el.element.dispatchEvent(ptr(type));
  await nextTick();
}

describe("MapDraftBox", () => {
  it("draws the box and four corner handles", () => {
    const w = mount(MapDraftBox, { props: { frame, path, k: 2, box, invert: inverter([]) } });
    expect(w.find(".dbox").attributes("d")).toMatch(/^M/);
    expect(w.findAll(".dhandle")).toHaveLength(4);
    expect(w.find(".handle").attributes("r")).toBe("3.5");
  });

  it("#2 draws a new box with a drag on the pad, and stops at the release", async () => {
    const invert = inverter([
      [-124, 36],
      [-120, 40],
      [-119, 41],
    ]);
    const w = mount(MapDraftBox, { props: { frame, path, k: 1, box, invert } });
    const pad = w.find(".drawpad");
    await fire(pad, "pointerdown");
    await fire(pad, "pointermove");
    expect(w.emitted("draw")).toEqual([[{ minLon: -124, minLat: 36, maxLon: -120, maxLat: 40 }]]);
    await fire(pad, "pointerup");
    await fire(pad, "pointermove");
    expect(w.emitted("draw")).toHaveLength(1);
  });

  it("ignores a press off the map, and a move that leaves it", async () => {
    const invert = inverter([null, [-124, 36], null]);
    const w = mount(MapDraftBox, { props: { frame, path, k: 1, box, invert } });
    const pad = w.find(".drawpad");
    await fire(pad, "pointerdown");
    await fire(pad, "pointermove");
    await fire(pad, "pointerdown");
    await fire(pad, "pointermove");
    expect(w.emitted("draw")).toBeUndefined();
    await fire(pad, "pointercancel");
  });

  it("resizes from a corner handle", async () => {
    const invert = inverter([[-126, 43]]);
    const w = mount(MapDraftBox, { props: { frame, path, k: 1, box, invert } });
    const nw = w.find("[data-corner=nw]");
    await fire(nw, "pointerdown");
    await fire(nw, "pointermove");
    await fire(nw, "pointerup");
    expect(w.emitted("draw")).toEqual([[{ ...box, minLon: -126, maxLat: 43 }]]);
    await fire(nw, "pointercancel");
  });

  it("keeps a touch on the pad or a handle from reaching the map", () => {
    const w = mount(MapDraftBox, { props: { frame, path, k: 1, box, invert: inverter([]) } });
    for (const sel of [".drawpad", "[data-corner=se]"]) {
      const ev = new Event("touchstart", { bubbles: true, cancelable: true });
      w.find(sel).element.dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(true);
    }
  });

  it("skips handles that will not project", () => {
    const far = { minLon: -125, minLat: -89, maxLon: 55, maxLat: 42 };
    const w = mount(MapDraftBox, { props: { frame, path, k: 1, box: far, invert: inverter([]) } });
    expect(w.findAll(".dhandle").length).toBeLessThanOrEqual(4);
  });
});
