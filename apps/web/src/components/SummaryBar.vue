<script setup lang="ts">
import { computed } from "vue";
import { vHint } from "../lib/hint.js";
import { useInjected } from "../lib/keys.js";
import { byNewest, SUMMARY, type Arrival, type LinePart } from "../lib/summary-fold.js";

/**
 * The one switch above a page's tiles (summary fold design): hidden, it shows the page's figures
 * on one line, led by a chip for each arrival since the hide.
 */
const props = defineProps<{ line: LinePart[]; arrivals: Arrival[] }>();
const fold = useInjected(SUMMARY);
/** Chips before the rest are counted as "+N". */
const CHIPS = 3;
const sorted = computed(() => [...props.arrivals].sort(byNewest));
const fresh = computed(() => fold.hidden.value && sorted.value.length > 0);
const label = computed(() => {
  if (!fold.hidden.value) return "Hide summary";
  return fresh.value ? `Show summary · ${String(sorted.value.length)} new` : "Show summary";
});

function toggle(): void {
  if (fold.hidden.value) fold.show();
  else fold.hide();
}
</script>

<template>
  <div class="sumbar" data-tour="summary.fold">
    <button
      v-hint="
        fold.hidden.value
          ? 'Bring back the tiles and cards'
          : 'Fold the tiles and cards into one line, to give the map more room'
      "
      type="button"
      class="sumbtn"
      :class="{ fresh }"
      :aria-expanded="!fold.hidden.value"
      @click="toggle"
    >
      <svg class="car" viewBox="0 0 10 10" aria-hidden="true">
        <path d="M1.5 3.2 5 6.8l3.5-3.6" />
      </svg>
      {{ label }}
    </button>
    <span v-if="fold.hidden.value" class="sumline">
      <button
        v-for="a in sorted.slice(0, CHIPS)"
        :key="a.key"
        v-hint="'Open it'"
        type="button"
        class="newchip"
        :style="{ '--sevc': a.colour }"
        @click="a.open()"
      >
        <b>NEW</b>{{ a.text }}
      </button>
      <span v-if="sorted.length > CHIPS" class="newmore">+{{ sorted.length - CHIPS }}</span>
      <span v-for="p in line" :key="p.kind" class="sumpart" :class="p.kind">{{ p.text }}</span>
    </span>
    <span v-else class="sumrule" aria-hidden="true"></span>
  </div>
</template>
