import type { BBox } from "@tectonic/shared";
import { shallowRef, type Ref } from "vue";

/** The box of the region being created or edited, shared by the form and the map; null when closed. */
export interface RegionDraft {
  box: Readonly<Ref<BBox | null>>;
  set(b: BBox | null): void;
}

export function createRegionDraft(): RegionDraft {
  const box = shallowRef<BBox | null>(null);
  return {
    box,
    set(b) {
      box.value = b;
    },
  };
}
