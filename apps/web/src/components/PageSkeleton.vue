<script setup lang="ts">
import { computed } from "vue";
import { pageShell } from "../lib/page-shell.js";

/**
 * The page's blocks as placeholders while the regions load (layout reserve design): the same
 * markup `index.html` paints before the bundle runs, so mounting does not move anything.
 */
const props = defineProps<{ path: string; stored: string | null }>();
const html = computed(() => pageShell(props.path, props.stored));
</script>

<template>
  <!-- eslint-disable-next-line vue/no-v-html -- built by pageShell from fixed strings, no input text -->
  <div class="pageshell" v-html="html"></div>
</template>
