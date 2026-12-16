<script setup lang="ts">
import type { ApiEventDetail } from "@tectonic/shared";
import { computed, ref } from "vue";
import { useInjected, ZONE } from "../lib/keys.js";
import { revisionLines } from "../lib/revisions.js";

/** The event's revisions since they were first kept (D-023): a count that opens to the changes. */
const props = defineProps<{ detail: ApiEventDetail }>();
const zone = useInjected(ZONE);
const open = ref(false);
const revisions = computed(() => props.detail.revisions ?? []);
const lines = computed(() => revisionLines(revisions.value, props.detail, zone.value));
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
