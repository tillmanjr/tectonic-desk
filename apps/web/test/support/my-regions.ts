import type { MyRegionDraft } from "@tectonic/shared";

/** A Storage stand-in that keeps what is written, so a second store reads it back like a reload. */
export function memoryStorage(): Pick<Storage, "getItem" | "setItem"> {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
  };
}

/** A valid draft south of Chile's Ñuble region, with every field overridable. */
export function myRegion(over: Partial<MyRegionDraft> = {}): MyRegionDraft {
  return {
    name: "Region",
    bbox: { minLon: -74, minLat: -40, maxLon: -69, maxLat: -34 },
    content: "everything",
    minMag: 2.5,
    days: 30,
    faults: { mode: "all" },
    volcanoes: { mode: "all" },
    ...over,
  };
}
