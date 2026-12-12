<script setup lang="ts">
import { computed } from "vue";
import { ago, fmtClock, fmtInt, fmtStamp } from "../lib/format.js";
import { isMyRegionId } from "@tectonic/shared";
import { CATALOG, CLOCK, STATUS, useInjected, ZONE } from "../lib/keys.js";

const STALE_MS = 30 * 60_000;
const poll = useInjected(STATUS);
const clock = useInjected(CLOCK);
const zone = useInjected(ZONE);

const state = computed<{ cls: string; text: string }>(() => {
  const since = poll.errorSince.value;
  if (since !== null) {
    return {
      cls: "bad",
      text: `API unreachable since ${fmtClock(since.toISOString(), zone.value)}`,
    };
  }
  const s = poll.status.value;
  if (s === null) return { cls: "", text: "Connecting to the catalog…" };
  if (s.lastSuccessfulFeed === null) {
    return { cls: "warn", text: "Live · USGS ComCat · no feed sync yet" };
  }
  const now = clock.now.value;
  const age = now.getTime() - Date.parse(s.lastSuccessfulFeed);
  return {
    cls: age > STALE_MS ? "warn" : "",
    text: `Live · USGS ComCat · feed synced ${fmtStamp(s.lastSuccessfulFeed, zone.value)} · ${ago(s.lastSuccessfulFeed, now)} ago`,
  };
});

const { region } = useInjected(CATALOG);
/** The reader's own regions live in this browser only; say so wherever one is open. */
const mine = computed(() => {
  const r = region.value;
  return r !== null && isMyRegionId(r.id) ? `${r.name} · saved on this device only` : "";
});

const totals = computed(() => {
  const s = poll.status.value;
  if (s === null) return "";
  const since = s.events.oldest === null ? "" : ` since ${s.events.oldest.slice(0, 10)}`;
  return `${fmtInt(s.events.total)} events${since} · ${fmtInt(s.mechanisms.total)} solutions`;
});
</script>

<template>
  <div class="status" :class="state.cls" aria-live="polite" data-tour="status">
    <span>{{ state.text }}</span>
    <span v-if="totals !== ''">{{ totals }}</span>
    <span v-if="mine !== ''" class="mine">{{ mine }}</span>
  </div>
</template>
