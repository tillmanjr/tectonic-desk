<script setup lang="ts">
import type { BBox } from "@tectonic/shared";
import type { GeoPath } from "d3-geo";
import { computed, ref } from "vue";
import { boxFromPoints, boxRing, moveCorner, type Corner } from "../lib/box-draw.js";
import { capturePointer } from "../lib/dom.js";
import { pathOf, projectPoint, type MapFrame } from "../lib/geo.js";

/**
 * The box of the region being defined. While the region form is open a drag anywhere on the map
 * draws a new box and the corner handles resize it; the map pans again once the form closes.
 */
const props = defineProps<{
  frame: MapFrame;
  path: GeoPath;
  k: number;
  box: BBox;
  invert: (ev: PointerEvent) => [number, number] | null;
}>();
const emit = defineEmits<{ draw: [box: BBox] }>();

const HANDLE_R = 7;
const HIT_R = 16;
/** Far enough past the frame that the pad still covers the map when zoomed out or panned. */
const PAD = 4000;

const d = computed(() =>
  pathOf(props.path, { type: "Polygon", coordinates: [boxRing(props.box)] }),
);
const CORNERS: Corner[] = ["nw", "ne", "sw", "se"];
const handles = computed(() =>
  CORNERS.map((c) => {
    const b = props.box;
    const lon = c.endsWith("w") ? b.minLon : b.maxLon;
    const lat = c.startsWith("s") ? b.minLat : b.maxLat;
    const [x, y] = projectPoint(props.frame.projection, [lon, lat]);
    return { c, x, y };
  }).filter((h) => Number.isFinite(h.x) && Number.isFinite(h.y)),
);

type Drag = { kind: "new"; from: [number, number] } | { kind: "corner"; corner: Corner };
const drag = ref<Drag | null>(null);

function startNew(ev: PointerEvent): void {
  const ll = props.invert(ev);
  if (ll === null) return;
  capturePointer(ev);
  drag.value = { kind: "new", from: ll };
}
function startCorner(ev: PointerEvent, corner: Corner): void {
  capturePointer(ev);
  drag.value = { kind: "corner", corner };
}
function move(ev: PointerEvent): void {
  const g = drag.value;
  const ll = g === null ? null : props.invert(ev);
  if (g === null || ll === null) return;
  emit(
    "draw",
    g.kind === "new"
      ? boxFromPoints(props.frame.projection, g.from, ll)
      : moveCorner(props.box, g.corner, ll),
  );
}
function end(): void {
  drag.value = null;
}
</script>

<template>
  <g class="draftbox" data-hit data-layer="draftbox">
    <!-- The pad takes every press while the form is open; its touchstart stays here so d3-zoom
         and the page leave the gesture alone. -->
    <rect
      class="drawpad"
      :x="-PAD"
      :y="-PAD"
      :width="frame.width + 2 * PAD"
      :height="frame.height + 2 * PAD"
      @pointerdown.stop.prevent="startNew"
      @pointermove="move"
      @pointerup="end"
      @pointercancel="end"
      @touchstart.stop.prevent
    />
    <path class="dbox" :d="d" :stroke-width="2 / k" />
    <g v-for="h in handles" :key="h.c" class="dhandle">
      <circle class="handle" :cx="h.x" :cy="h.y" :r="HANDLE_R / k" :stroke-width="2 / k" />
      <circle
        class="hhit"
        :data-corner="h.c"
        :cx="h.x"
        :cy="h.y"
        :r="HIT_R / k"
        @pointerdown.stop.prevent="startCorner($event, h.c)"
        @pointermove="move"
        @pointerup="end"
        @pointercancel="end"
        @touchstart.stop.prevent
      />
    </g>
  </g>
</template>
