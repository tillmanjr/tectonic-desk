import { describe, expect, it } from "vitest";
import {
  CONVENTIONAL_DEPTHS_KM,
  depthStatus,
  NO_DEPTH_TYPE,
  normalizeDepthType,
} from "../src/index.js";

describe("depth status (fixed depths design, F1-F3, F8)", () => {
  it("normalises ComCat's two spellings and drops blanks", () => {
    expect(normalizeDepthType("OPERATOR_ASSIGNED")).toBe("operator assigned");
    expect(normalizeDepthType(" from location ")).toBe("from location");
    expect(normalizeDepthType("CONSTRAINED_BY_DEPTH_PHASES")).toBe("constrained by depth phases");
    expect(normalizeDepthType("")).toBeNull();
    expect(normalizeDepthType(undefined)).toBeNull();
    expect(normalizeDepthType(7)).toBeNull();
  });

  it("lets a known depth type decide", () => {
    expect(depthStatus(5.1, "operator assigned")).toBe("fixed");
    expect(depthStatus(10, "from location")).toBe("computed");
    expect(depthStatus(10, "from modeling of broad-band p waveforms")).toBe("computed");
    expect(depthStatus(35, "from location")).toBe("computed");
  });

  it("falls back to the conventional values when the type is unknown", () => {
    expect(CONVENTIONAL_DEPTHS_KM).toEqual([0, 5, 10, 15, 33, 35]);
    for (const d of CONVENTIONAL_DEPTHS_KM) expect(depthStatus(d, null)).toBe("conventional");
    expect(depthStatus(33.0, null)).toBe("conventional");
    expect(depthStatus(33.2, null)).toBe("computed");
    expect(depthStatus(null, null)).toBe("unknown");
    expect(depthStatus(null, "operator assigned")).toBe("unknown");
    // ComCat giving no depth type leaves the rule in force.
    expect(depthStatus(33, NO_DEPTH_TYPE)).toBe("conventional");
    expect(depthStatus(41.2, NO_DEPTH_TYPE)).toBe("computed");
  });
});
