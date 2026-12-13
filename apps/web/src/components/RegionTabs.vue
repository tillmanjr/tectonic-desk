<script setup lang="ts">
import { showsEarthquakes, type ApiRegion, type MyRegion } from "@tectonic/shared";
import { computed, onUnmounted, ref } from "vue";
import { CATALOG, MY_REGIONS, SETTINGS, useInjected } from "../lib/keys.js";
import { vHint } from "../lib/hint.js";
import { MAX_PINNED, tabLayout, toApiRegion, type RegionPage } from "../lib/my-regions.js";
import RegionsIO from "./RegionsIO.vue";

const props = defineProps<{ page: RegionPage }>();
const emit = defineEmits<{ pick: [id: string]; create: []; edit: [id: string] }>();
const { regions, region } = useInjected(CATALOG);
const mine = useInjected(MY_REGIONS);
/** The preset's floor and trailing window, short enough to sit beside its name: `M4.5+ · 7 d`. */
const windowOf = (r: ApiRegion): string => `M${String(r.minMag)}+ · ${String(r.days)} d`;
const shortOf = (r: MyRegion): string =>
  showsEarthquakes(r.content) ? windowOf(toApiRegion(r)) : "volcanoes";
const hintOf = (r: MyRegion): string => `${toApiRegion(r).subtitle} · saved on this device`;

/** Custom regions are a Labs feature: while it is off, none of the reader's regions show here. */
const settings = useInjected(SETTINGS);
const labsOn = computed(() => settings.current.value.labs.customRegions);
const list = computed(() => (labsOn.value ? mine.list.value : []));
const layout = computed(() =>
  tabLayout(list.value, mine.pinned.value, mine.recent.value, region.value?.id ?? null, props.page),
);
const tabs = computed(() => {
  const { inline, temp } = layout.value;
  return temp === null ? inline : [...inline, temp];
});
const pinned = computed(() => list.value.filter((r) => mine.pinned.value.includes(r.id)));
const pinFull = computed(() => mine.pinned.value.length >= MAX_PINNED);
const hasMenu = computed(
  () => layout.value.more.length > 0 || layout.value.hidden > 0 || pinned.value.length > 0,
);

const menuOpen = ref(false);
function onOutside(e: PointerEvent): void {
  const t = e.target;
  if (t instanceof Element && t.closest(".regionmenu, .more") !== null) return;
  closeMenu();
}
function closeMenu(): void {
  menuOpen.value = false;
  document.removeEventListener("pointerdown", onOutside);
}
function toggleMenu(): void {
  if (menuOpen.value) {
    closeMenu();
    return;
  }
  menuOpen.value = true;
  document.addEventListener("pointerdown", onOutside);
}
function pickFromMenu(id: string): void {
  closeMenu();
  emit("pick", id);
}
function togglePin(id: string): void {
  if (mine.pinned.value.includes(id)) mine.unpin(id);
  else mine.pin(id);
}
onUnmounted(closeMenu);
</script>

<template>
  <div class="tabs" role="tablist" aria-label="Region" data-tour="regions">
    <button
      v-for="r in regions"
      :key="r.id"
      v-hint="r.subtitle"
      type="button"
      role="tab"
      :aria-selected="r.id === region?.id"
      @click="emit('pick', r.id)"
    >
      <span class="tname">{{ r.name }}</span
      ><small>{{ windowOf(r) }}</small>
    </button>
    <span v-for="r in tabs" :key="r.id" class="mytab" :class="{ on: r.id === region?.id }">
      <button
        v-hint="hintOf(r)"
        type="button"
        role="tab"
        class="mine"
        :class="{ temp: r === layout.temp }"
        :aria-selected="r.id === region?.id"
        @click="emit('pick', r.id)"
      >
        <span class="tname">{{ r.name }}</span
        ><small>{{ shortOf(r) }}</small>
      </button>
      <button
        v-if="r.id === region?.id"
        v-hint="'Edit this region'"
        type="button"
        class="edit"
        :aria-label="`Edit ${r.name}`"
        @click="emit('edit', r.id)"
      >
        ✎
      </button>
    </span>
    <button
      v-if="hasMenu"
      v-hint="'Your other regions, pins, export and import'"
      type="button"
      class="more"
      aria-haspopup="menu"
      :aria-expanded="menuOpen"
      @click="toggleMenu"
    >
      More{{ layout.more.length > 0 ? ` (${String(layout.more.length)})` : "" }} ▾
    </button>
    <button
      v-if="labsOn"
      v-hint="'Define your own region: a box, what it shows, and which faults or volcanoes'"
      type="button"
      class="newregion"
      aria-label="New region"
      @click="emit('create')"
    >
      ＋
    </button>
    <div v-if="menuOpen" class="regionmenu" role="menu">
      <div v-for="r in layout.more" :key="r.id" class="mrow">
        <button type="button" role="menuitem" class="mpick" @click="pickFromMenu(r.id)">
          {{ r.name }}
        </button>
        <small>{{ shortOf(r) }}</small>
        <button
          v-hint="
            pinFull
              ? `Unpin one first; at most ${String(MAX_PINNED)} stay inline`
              : 'Keep this tab inline'
          "
          type="button"
          class="pin"
          :data-pin="r.id"
          :disabled="pinFull"
          @click="togglePin(r.id)"
        >
          Pin
        </button>
      </div>
      <div v-for="r in pinned" :key="r.id" class="mrow pinned">
        <span class="mname">{{ r.name }}</span>
        <small>pinned</small>
        <button
          v-hint="'Let this tab give way to recently used ones'"
          type="button"
          class="pin"
          :data-pin="r.id"
          @click="togglePin(r.id)"
        >
          Unpin
        </button>
      </div>
      <p v-if="layout.hidden > 0" class="mhint">
        {{ layout.hidden }} more not shown on this page: what they show doesn't fit it.
      </p>
      <RegionsIO />
    </div>
  </div>
</template>
