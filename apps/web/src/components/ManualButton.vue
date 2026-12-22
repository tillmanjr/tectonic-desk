<script setup lang="ts">
import HeaderIcon from "./HeaderIcon.vue";
import { vHint } from "../lib/hint.js";

/** The header's Field manual button: the word, or in icons its notebook glyph with the word as its name. */
defineProps<{ current: boolean; icons: boolean }>();
const emit = defineEmits<{ open: [] }>();
const HINT = "Every deep dive, a chapter to each part of the desk, with the quick tours";
const ICON_HINT =
  "Field manual · every deep dive, a chapter to each part of the desk, with the quick tours";
</script>

<template>
  <nav class="pages manualnav" aria-label="Field manual">
    <button
      v-hint="icons ? ICON_HINT : HINT"
      type="button"
      data-tour="manual"
      :aria-label="icons ? 'Field manual' : undefined"
      :aria-current="current ? 'page' : undefined"
      @click="emit('open')"
    >
      <HeaderIcon v-if="icons" name="manual" />
      <template v-else>Field manual</template>
    </button>
  </nav>
</template>
