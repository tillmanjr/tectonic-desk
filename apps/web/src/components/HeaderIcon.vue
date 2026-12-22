<script setup lang="ts">
import { HEADER_ICONS, type IconName } from "../lib/header-icons.js";

/** One of the compact header's glyphs, decorative: the button around it carries the name. */
defineProps<{ name: IconName }>();
</script>

<template>
  <svg class="hicon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <template v-for="(s, i) in HEADER_ICONS[name]" :key="i">
      <path v-if="s.kind === 'path'" :d="s.d" :class="{ solid: s.solid, faint: s.faint }" />
      <circle v-else cx="12" cy="12" :r="s.r" :class="{ solid: s.solid, knock: s.knock }" />
    </template>
  </svg>
</template>
