<script setup lang="ts">
import type { ApiEventDetail } from "@tectonic/shared";
import { computed, ref } from "vue";
import { useInjected, ZONE } from "../lib/keys.js";
import { revisionLines } from "../lib/revisions.js";

/**
 * The event's revisions since they were first kept (D-023): a count that opens
 * to the changes. `depthType` is the panel's (stored or looked up), so the
 * event's side of the last change agrees with its depth line (D-024).
 */
const props = defineProps<{ detail: ApiEventDetail; depthType: string | null }>();
const zone = useInjected(ZONE);
const open = ref(false);
const revisions = computed(() => props.detail.revisions ?? []);
const lines = computed(() =>
  revisionLines(revisions.value, { ...props.detail, depthType: props.depthType }, zone.value),
);
</script>

<template>
  <div v-if="revisions.length > 0" class="revisions">
    <button type="button" class="revtoggle" :aria-expanded="open" @click="open = !open">
      Revisions ({{ revisions.length }})
    </button>
    <ol v-if="open">
      <li v-for="(line, i) in lines" :key="i">{{ line }}</li>
    </ol>
  </div>
</template>
