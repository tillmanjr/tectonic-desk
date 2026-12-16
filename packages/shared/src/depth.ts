/**
 * Depths networks assign by convention when they cannot resolve one: 33 and 10 km
 * in the NEIC PDE, 0, 5, 15 and 35 km elsewhere. A depth at exactly one of these,
 * with no depth type to say otherwise, is probably fixed (D-021).
 */
export const CONVENTIONAL_DEPTHS_KM = [0, 5, 10, 15, 33, 35];

/** Stored when ComCat's detail has no depth type, so the answer is kept rather than asked again. */
export const NO_DEPTH_TYPE = "none";

/**
 * `fixed`: ComCat says the operator assigned it. `conventional`: the type is
 * unknown (or ComCat gives none) and the depth is a conventional value.
 * `computed`: anything else with a depth. `unknown`: no depth.
 */
export type DepthStatus = "fixed" | "conventional" | "computed" | "unknown";

/** ComCat spells depth types both ways (`OPERATOR_ASSIGNED`, `operator assigned`). */
export function normalizeDepthType(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim().replaceAll("_", " ").toLowerCase();
  return s.length > 0 ? s : null;
}

export function depthStatus(depthKm: number | null, depthType: string | null): DepthStatus {
  if (depthKm === null) return "unknown";
  if (depthType !== null && depthType !== NO_DEPTH_TYPE) {
    return depthType === "operator assigned" ? "fixed" : "computed";
  }
  return CONVENTIONAL_DEPTHS_KM.includes(depthKm) ? "conventional" : "computed";
}
