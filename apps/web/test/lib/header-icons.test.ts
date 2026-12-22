import { describe, expect, it } from "vitest";
import { HEADER_ICONS, REGION_ICONS, shortName } from "../../src/lib/header-icons.js";

describe("shortName", () => {
  it("takes three letters of one word, or the initials of up to three words", () => {
    expect(shortName("Cascadia")).toBe("CAS");
    expect(shortName("Pacific Northwest")).toBe("PN");
    expect(shortName("Gulf of Alaska Arc")).toBe("GOA");
    expect(shortName("Arc")).toBe("ARC");
  });
  it("keeps the name's own letters, diacritics included", () => {
    expect(shortName("Île d'Oléron")).toBe("ÎDO");
    expect(shortName("Ísland")).toBe("ÍSL");
    expect(shortName("  ")).toBe("");
  });
});

describe("the header's glyphs", () => {
  it("draw every icon and map the built-in regions", () => {
    for (const shapes of Object.values(HEADER_ICONS)) expect(shapes.length).toBeGreaterThan(0);
    expect(REGION_ICONS.global).toBe("global");
    expect(REGION_ICONS.wc).toBe("westcoast");
  });
});
