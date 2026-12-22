<script setup lang="ts">
import { computed } from "vue";
import HeaderIcon from "./HeaderIcon.vue";
import type { IconName } from "../lib/header-icons.js";
import { vHint } from "../lib/hint.js";
import { SETTINGS, useInjected } from "../lib/keys.js";
import type { Page } from "../router.js";

/** `page` is null off the four pages (the Field manual), when none is current. */
defineProps<{ page: Page | null }>();
const emit = defineEmits<{ pick: [page: Page] }>();
const settings = useInjected(SETTINGS);
/** Settings → Header buttons → Icons: a glyph each, the word in the hint and the accessible name. */
const icons = computed(() => settings.current.value.headerButtons === "icons");
const PAGES: { id: Page; label: string; icon: IconName; hint: string }[] = [
  {
    id: "active",
    label: "Active Earth",
    icon: "active",
    hint: "Earthquakes and volcanoes on one map",
  },
  {
    id: "earthquakes",
    label: "Earthquakes",
    icon: "earthquakes",
    hint: "The catalog: map, cards, charts and table",
  },
  {
    id: "volcanoes",
    label: "Volcanoes",
    icon: "volcanoes",
    hint: "GVP volcanoes with USGS and GeoNet alert levels",
  },
  { id: "space", label: "Space", icon: "space", hint: "Solar wind, flares, CMEs and aurora" },
];
</script>

<template>
  <nav class="pages" aria-label="Page" data-tour="pages">
    <template v-for="p in PAGES" :key="p.id">
      <button
        v-if="icons"
        v-hint="`${p.label} · ${p.hint}`"
        type="button"
        :aria-label="p.label"
        :aria-current="p.id === page ? 'page' : undefined"
        @click="emit('pick', p.id)"
      >
        <HeaderIcon :name="p.icon" />
      </button>
      <button
        v-else
        type="button"
        :aria-current="p.id === page ? 'page' : undefined"
        @click="emit('pick', p.id)"
      >
        {{ p.label }}
      </button>
    </template>
  </nav>
</template>
