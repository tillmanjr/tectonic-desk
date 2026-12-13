<script setup lang="ts">
import { computed } from "vue";
import { fmtMag, placeOf } from "../lib/format.js";
import { CATALOG, CLOCK, useInjected } from "../lib/keys.js";
import { summary } from "../lib/stats.js";
import { vHint } from "../lib/hint.js";

const { events, scope } = useInjected(CATALOG);
const clock = useInjected(CLOCK);
const s = computed(() => summary(events.value, clock.now.value));
</script>

<template>
  <section class="stats earthquakes" aria-label="Summary" data-tour="summary">
    <div class="stat">
      <div class="k">Events</div>
      <div class="v num">{{ s.count }}</div>
      <div class="s">{{ s.last24h }} in the last 24 h</div>
      <div v-if="scope !== null" class="s scope">{{ scope.label }}</div>
    </div>
    <div class="stat">
      <div class="k">Largest</div>
      <template v-if="s.largest !== null">
        <div class="v num">M{{ fmtMag(s.largest.mag) }}</div>
        <div v-hint="placeOf(s.largest.e)" class="s">{{ placeOf(s.largest.e) }}</div>
      </template>
      <template v-else>
        <div class="v num">—</div>
        <div class="s">no events in this window</div>
      </template>
    </div>
    <div class="stat">
      <div class="k">Mechanisms</div>
      <div class="v num">{{ s.withSolution }}</div>
      <div class="s">events with a solution</div>
    </div>
    <div class="stat">
      <div class="k">Deepest</div>
      <template v-if="s.deepest !== null">
        <div class="v num">
          {{ Math.round(s.deepest.km) }}<span style="font-size: 15px"> km</span>
        </div>
        <div v-hint="placeOf(s.deepest.e)" class="s">{{ placeOf(s.deepest.e) }}</div>
      </template>
      <template v-else>
        <div class="v num">—</div>
        <div class="s">no depths reported</div>
      </template>
    </div>
  </section>
</template>
