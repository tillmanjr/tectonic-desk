<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from "vue";
import ThemeToggle from "./ThemeToggle.vue";
import type { Zone } from "../lib/format.js";
import type { GlossaryOpen } from "../lib/glossary.js";
import { vHint } from "../lib/hint.js";
import { SETTINGS, useInjected } from "../lib/keys.js";
import type { HeaderButtons } from "../lib/settings.js";

/**
 * The header's settings menu: the time zone, the theme, the header buttons' form, the panel's beachball, auto-zoom to a
 * selected event, its panel in theater mode, the ◆ deep dive marks, the glossary's underlines and trigger, and Labs, behind one button. The menu stays in the page while closed (v-show) so a tour can flip
 * its switches by name and give them back at the end.
 */
defineProps<{ zone: Zone }>();
const emit = defineEmits<{ toggleZone: [] }>();
const open = ref(false);
const settings = useInjected(SETTINGS);
const diveMarks = computed(() => settings.current.value.diveMarks);
function toggleDiveMarks(): void {
  settings.set({ ...settings.current.value, diveMarks: !diveMarks.value });
}
const bowl = computed(() => settings.current.value.beachball === "bowl");
function toggleBeachball(): void {
  settings.set({ ...settings.current.value, beachball: bowl.value ? "flat" : "bowl" });
}
const autoZoom = computed(() => settings.current.value.autoZoom);
function toggleAutoZoom(): void {
  settings.set({ ...settings.current.value, autoZoom: !autoZoom.value });
}
const theaterDetails = computed(() => settings.current.value.theaterDetails);
function toggleTheaterDetails(): void {
  settings.set({ ...settings.current.value, theaterDetails: !theaterDetails.value });
}
const underlines = computed(() => settings.current.value.glossaryUnderlines);
function toggleUnderlines(): void {
  settings.set({ ...settings.current.value, glossaryUnderlines: !underlines.value });
}
const OPENS: readonly { id: GlossaryOpen; label: string; hint: string }[] = [
  { id: "dblclick", label: "Double click", hint: "A double click on a term opens its entry" },
  { id: "click", label: "Click", hint: "A click on a term opens its entry" },
  { id: "off", label: "Off", hint: "Terms show their hint only" },
];
const HEADER_FORMS: readonly { id: HeaderButtons; label: string; hint: string }[] = [
  { id: "words", label: "Words", hint: "The header's buttons read in words" },
  {
    id: "icons",
    label: "Icons",
    hint: "Icons for the pages, regions, Marks and the Field manual, their names in the hints: a narrower header",
  },
];
function pickHeader(form: HeaderButtons): void {
  settings.set({ ...settings.current.value, headerButtons: form });
}
function pickOpen(mode: GlossaryOpen): void {
  settings.set({ ...settings.current.value, glossaryOpen: mode });
}
// Labs: experimental features, folded away until the reader opens the row.
const labsOpen = ref(false);
const customRegions = computed(() => settings.current.value.labs.customRegions);
function toggleCustomRegions(): void {
  settings.set({
    ...settings.current.value,
    labs: { ...settings.current.value.labs, customRegions: !customRegions.value },
  });
}
const root = ref<HTMLElement | null>(null);

function onPointerDown(e: Event): void {
  if (e.target instanceof Node && root.value?.contains(e.target) === true) return;
  open.value = false;
}
function onKey(e: KeyboardEvent): void {
  if (e.key === "Escape") {
    e.stopPropagation();
    open.value = false;
  }
}
watch(open, (on) => {
  if (on) document.addEventListener("pointerdown", onPointerDown);
  else document.removeEventListener("pointerdown", onPointerDown);
});
onUnmounted(() => {
  document.removeEventListener("pointerdown", onPointerDown);
});
</script>

<template>
  <div ref="root" class="settings" data-tour="settings" @keydown="onKey">
    <button
      v-hint="
        'Settings: time zone, theme, beachball, auto-zoom, theater details, deep dive marks and the glossary'
      "
      type="button"
      class="settings-btn"
      aria-haspopup="true"
      :aria-expanded="open"
      aria-controls="settings-menu"
      aria-label="Settings"
      @click="open = !open"
    >
      ⚙
    </button>
    <div
      v-show="open"
      id="settings-menu"
      class="settings-menu"
      data-tour="settings"
      aria-label="Settings"
    >
      <div class="srow">
        <span class="slabel">Times</span>
        <button
          v-hint="'Show every date and time in UTC or in your browser\'s zone'"
          type="button"
          class="theme-btn fixed"
          @click="emit('toggleZone')"
        >
          {{ zone === "utc" ? "UTC" : "local" }}
        </button>
      </div>
      <div class="srow">
        <span class="slabel">Theme</span>
        <ThemeToggle />
      </div>
      <div class="srow">
        <span class="slabel">Header buttons</span>
        <span class="sseg" role="group" aria-label="Header buttons" data-tour="settings.header">
          <button
            v-for="o in HEADER_FORMS"
            :key="o.id"
            v-hint="o.hint"
            type="button"
            :aria-pressed="settings.current.value.headerButtons === o.id"
            @click="pickHeader(o.id)"
          >
            {{ o.label }}
          </button>
        </span>
      </div>
      <div class="srow">
        <span class="slabel">Beachball</span>
        <button
          v-hint="
            'Draws the event panel\'s beachball flat, or as the inside of the focal sphere: a bowl that opens tilted, settles to the equal-area plot and tilts again with a slider'
          "
          type="button"
          class="theme-btn fixed"
          data-tour="settings.beachball"
          :aria-pressed="bowl"
          @click="toggleBeachball"
        >
          {{ bowl ? "Bowl" : "Flat" }}
        </button>
      </div>
      <div class="srow">
        <span class="slabel">Auto-zoom event</span>
        <button
          v-hint="
            'Pans and zooms the map to an earthquake or volcano when you select it; off leaves the map where you put it and only opens the panel'
          "
          type="button"
          class="theme-btn fixed"
          data-tour="settings.autozoom"
          :aria-pressed="autoZoom"
          @click="toggleAutoZoom"
        >
          {{ autoZoom ? "On" : "Off" }}
        </button>
      </div>
      <div class="srow">
        <span class="slabel">Theater mode event details</span>
        <button
          v-hint="
            'Shows the side panel of a selected earthquake or volcano over the map in theater mode; off keeps the theater to the map alone'
          "
          type="button"
          class="theme-btn fixed"
          data-tour="settings.theater"
          :aria-pressed="theaterDetails"
          @click="toggleTheaterDetails"
        >
          {{ theaterDetails ? "On" : "Off" }}
        </button>
      </div>
      <div class="srow">
        <span class="slabel">Deep dive marks</span>
        <button
          v-hint="'Shows or hides the ◆ on each part of the desk that lists its deep dives'"
          type="button"
          class="theme-btn fixed"
          data-tour="settings.marks"
          :aria-pressed="diveMarks"
          @click="toggleDiveMarks"
        >
          {{ diveMarks ? "On" : "Off" }}
        </button>
      </div>
      <div class="srow">
        <span class="slabel">Glossary underlines</span>
        <button
          v-hint="
            'Draws a faint dotted underline under the terms the Glossary in the Field manual explains'
          "
          type="button"
          class="theme-btn fixed"
          data-tour="settings.underlines"
          :aria-pressed="underlines"
          @click="toggleUnderlines"
        >
          {{ underlines ? "On" : "Off" }}
        </button>
      </div>
      <div class="srow">
        <span class="slabel">Open glossary on</span>
        <span class="sseg" role="group" aria-label="Open glossary on" data-tour="settings.glossary">
          <button
            v-for="o in OPENS"
            :key="o.id"
            v-hint="o.hint"
            type="button"
            :aria-pressed="settings.current.value.glossaryOpen === o.id"
            @click="pickOpen(o.id)"
          >
            {{ o.label }}
          </button>
        </span>
      </div>
      <div class="labs">
        <button
          type="button"
          class="labs-head"
          :aria-expanded="labsOpen"
          aria-controls="labs-body"
          @click="labsOpen = !labsOpen"
        >
          <span class="slabel">Labs</span>
          <span class="chev" aria-hidden="true">{{ labsOpen ? "▾" : "▸" }}</span>
        </button>
        <div v-if="labsOpen" id="labs-body" class="labs-body">
          <div class="srow">
            <span class="slabel">Custom regions</span>
            <button
              v-hint="
                'Your own regions: a box, what it shows, and optionally the faults or volcanoes it keeps, saved in this browser'
              "
              type="button"
              class="theme-btn fixed lab-custom-regions"
              :aria-pressed="customRegions"
              @click="toggleCustomRegions"
            >
              {{ customRegions ? "On" : "Off" }}
            </button>
          </div>
          <p class="hint">Experimental features; they may change or go away.</p>
        </div>
      </div>
    </div>
  </div>
</template>
