<script setup lang="ts">
import { vTerm } from "../lib/term.js";

/** The legend row for hollow markers, shown while one is plotted (D-021). */
</script>

<template>
  <span class="sw fixedrow">
    <svg width="12" height="12" aria-hidden="true">
      <circle cx="6" cy="6" r="4.5" fill="none" style="stroke: var(--shallow)" stroke-width="1.5" />
    </svg>
    <span>Hollow: <span v-term="'depth'">fixed or conventional depth</span></span>
  </span>
</template>
