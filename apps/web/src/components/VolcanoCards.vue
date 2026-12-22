<script setup lang="ts">
import CardGrid from "./CardGrid.vue";
import { ago, dateIn, fmtStamp } from "../lib/format.js";
import { CLOCK, SELECT_VOLCANO, useInjected, VOLCANOES, ZONE } from "../lib/keys.js";
import { useIsNew } from "../lib/summary-fold.js";
import { aviationColor, bulletinName, isElevated, statusLabel } from "../lib/volcanoes.js";

/** Rows of cards before the "more" control; null shows them all. */
const props = withDefaults(defineProps<{ rows?: number | null }>(), { rows: null });
const store = useInjected(VOLCANOES);
const clock = useInjected(CLOCK);
const zone = useInjected(ZONE);
const selectVolcano = useInjected(SELECT_VOLCANO);
/** Changed while the summary was hidden: outlined until the next hide. */
const isNew = useIsNew();
</script>

<template>
  <CardGrid
    v-slot="{ limit }"
    label="Elevated or changed in the last 7 days"
    :count="store.attention.value.length"
    :rows="props.rows"
    tour="volcano.cards"
  >
    <!-- Until the live status has loaded (or failed), the rows keep their place (layout reserve). -->
    <template v-if="store.liveAt.value === null && store.error.value === null">
      <div v-for="i in props.rows ?? 1" :key="i" class="phrow volcanoes" aria-hidden="true"></div>
    </template>
    <p v-else-if="store.attention.value.length === 0" class="note">
      No monitored volcano is above normal and none changed status in the last 7 days.
    </p>
    <button
      v-for="a in store.attention.value.slice(0, limit ?? store.attention.value.length)"
      :key="`${a.status.source}:${a.status.key}`"
      type="button"
      class="mcard vcard"
      :class="{ isnew: isNew(a.status.levelSince) }"
      :style="{ '--sevc': aviationColor(a.status.color) }"
      :disabled="a.volcano === null"
      @click="a.volcano !== null && selectVolcano(a.volcano.number)"
    >
      <span class="dot" :style="{ background: aviationColor(a.status.color) }"></span>
      <span>
        <span class="t"
          >{{ a.status.name
          }}<template v-if="a.volcano !== null"> · {{ a.volcano.country }}</template></span
        >
        <span class="pill" :style="{ color: aviationColor(a.status.color) }">{{
          statusLabel(a.status)
        }}</span>
        <span v-if="!isElevated(a.status)" class="pill">back to normal</span>
        <span class="lines">
          <span class="m">
            {{ isElevated(a.status) ? "at this level since" : "changed" }}
            {{ fmtStamp(a.status.levelSince, zone) }} ·
            {{ ago(a.status.levelSince, clock.now.value) }} ago
          </span>
          <span v-if="a.status.synopsis !== null" class="m">{{ a.status.synopsis }}</span>
        </span>
      </span>
    </button>
  </CardGrid>
  <p v-if="store.bulletins.value.length > 0" class="bulletins">
    Range bulletins:
    <span v-for="b in store.bulletins.value" :key="`${b.source}:${b.key}`" class="bulletin">
      {{ bulletinName(b) }} · {{ statusLabel(b) }} · {{ dateIn(b.noticeAt ?? b.observedAt, zone) }}
      <a v-if="b.url !== null" :href="b.url" target="_blank" rel="noopener">notice</a>
    </span>
  </p>
</template>
