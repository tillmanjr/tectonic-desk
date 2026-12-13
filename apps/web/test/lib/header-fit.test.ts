import { afterEach, describe, expect, it, vi } from "vitest";
import { fitsOneLine, watchOneLine } from "../../src/lib/header-fit.js";

describe("fitsOneLine", () => {
  it("fits the parts and the gaps between them into the room there is", () => {
    expect(fitsOneLine(1000, [300, 400, 260], 20)).toBe(true);
    expect(fitsOneLine(999, [300, 400, 260], 20)).toBe(false);
    expect(fitsOneLine(10, [], 20)).toBe(true);
  });
});

describe("watchOneLine", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** An element whose width and style the test sets. */
  function box(width: number): HTMLElement {
    const el = document.createElement("div");
    el.getBoundingClientRect = () => ({ width }) as DOMRect;
    return el;
  }

  it("reports whether the header's parts fit one line, again on every resize, until stopped", () => {
    let fire: () => void = () => undefined;
    const observe = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(cb: () => void) {
          fire = cb;
        }
        observe = observe;
        disconnect = disconnect;
      },
    );
    const header = document.createElement("header");
    header.style.paddingRight = "82px";
    header.style.columnGap = "20px";
    document.body.append(header);
    let width = 1082;
    Object.defineProperty(header, "clientWidth", { get: () => width });
    const parts = [box(300), box(400), box(260)];
    const seen: boolean[] = [];
    const stop = watchOneLine(
      header,
      () => parts,
      (v) => seen.push(v),
    );
    expect(seen).toEqual([true]);
    expect(observe).toHaveBeenCalledTimes(4);
    width = 1081;
    fire();
    expect(seen).toEqual([true, false]);
    stop();
    expect(disconnect).toHaveBeenCalled();
  });

  it("reads a missing padding or gap as none", () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
    const header = document.createElement("header");
    Object.defineProperty(header, "clientWidth", { get: () => 100 });
    const seen: boolean[] = [];
    watchOneLine(
      header,
      () => [box(50), box(50)],
      (v) => seen.push(v),
    );
    expect(seen).toEqual([true]);
  });
});
