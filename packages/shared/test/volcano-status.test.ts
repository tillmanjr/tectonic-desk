import { describe, expect, it } from "vitest";
import { statusKind } from "../src/index.js";

describe("statusKind", () => {
  it("makes a USGS entry without a GVP number a range-wide bulletin, and nothing else", () => {
    expect(statusKind({ source: "usgs", number: null })).toBe("bulletin");
    expect(statusKind({ source: "usgs", number: 332010 })).toBe("volcano");
    expect(statusKind({ source: "geonet", number: null })).toBe("volcano");
  });
});
