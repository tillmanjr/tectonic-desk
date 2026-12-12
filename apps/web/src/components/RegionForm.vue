<script setup lang="ts">
import {
  lonSpan,
  myRegionErrors,
  showsEarthquakes,
  type MyRegion,
  type MyRegionDraft,
  type MyRegionErrors,
  type RegionContent,
} from "@tectonic/shared";
import { computed, ref } from "vue";
import { projectionNameFor } from "../lib/my-regions.js";
import ConfirmButton from "./ConfirmButton.vue";
import RegionsIO from "./RegionsIO.vue";

/** Creates or edits one of the reader's regions; the parent saves, so the form only validates. */
const props = defineProps<{ initial: MyRegion | MyRegionDraft }>();
const emit = defineEmits<{
  save: [r: MyRegion | MyRegionDraft];
  cancel: [];
  remove: [id: string];
}>();

/** The id when editing a saved region; null for a new one. */
const editId = "id" in props.initial ? props.initial.id : null;
const title = editId === null ? "New region" : "Edit region";
const name = ref(props.initial.name);
// Numbers are held as typed so a half-typed "-" or "1." stays in the field.
const text = (v: number): string => String(v);
const w = ref(text(props.initial.bbox.minLon));
const s = ref(text(props.initial.bbox.minLat));
const e = ref(text(props.initial.bbox.maxLon));
const n = ref(text(props.initial.bbox.maxLat));
const mag = ref(text(props.initial.minMag));
const days = ref(text(props.initial.days));
const content = ref<RegionContent>(props.initial.content);
const errors = ref<MyRegionErrors>({});

const num = (v: string): number => (v.trim() === "" ? Number.NaN : Number(v));
const draft = computed<MyRegion | MyRegionDraft>(() => ({
  ...props.initial,
  name: name.value,
  bbox: { minLon: num(w.value), minLat: num(s.value), maxLon: num(e.value), maxLat: num(n.value) },
  content: content.value,
  minMag: num(mag.value),
  days: num(days.value),
}));
/** "20.0° × 26.0° · crosses 180° · map: conic conformal", or nothing while the box is incomplete. */
const size = computed(() => {
  const b = draft.value.bbox;
  if (![b.minLon, b.minLat, b.maxLon, b.maxLat].every(Number.isFinite) || b.minLon === b.maxLon) {
    return "";
  }
  const span = lonSpan(b);
  const cross = b.minLon > b.maxLon ? " · crosses 180°" : "";
  return `${span.toFixed(1)}° × ${(b.maxLat - b.minLat).toFixed(1)}°${cross} · map: ${projectionNameFor(b)}`;
});
const CONTENTS: [RegionContent, string][] = [
  ["everything", "Everything"],
  ["earthquakes", "Earthquakes"],
  ["volcanoes", "Volcanoes"],
];
const pages = computed(() =>
  content.value === "everything"
    ? "Its tab appears on every page."
    : content.value === "earthquakes"
      ? "Its tab appears on Earthquakes and Active Earth."
      : "Its tab appears on Volcanoes and Active Earth.",
);
const bad = (k: keyof MyRegionErrors): string => (errors.value[k] === undefined ? "" : "bad");
const messages = computed(() => Object.values(errors.value));

function save(): void {
  errors.value = myRegionErrors(draft.value);
  if (messages.value.length === 0) emit("save", draft.value);
}
function remove(id: string): void {
  emit("remove", id);
}
</script>

<template>
  <form class="regionform" role="dialog" :aria-label="title" novalidate @submit.prevent="save">
    <h2>{{ title }}</h2>
    <div class="devnote">
      <p>
        Saved in this browser only. Other devices and browsers won't see it until you export it here
        and import it there.
      </p>
      <RegionsIO />
    </div>
    <label class="field">
      <span>Name</span>
      <input
        id="rf-name"
        v-model="name"
        type="text"
        :class="bad('name')"
        placeholder="e.g. Cascadia, Ñuble arc"
        autocomplete="off"
      />
    </label>
    <fieldset class="bounds">
      <legend>Bounds, decimal degrees (west and south negative)</legend>
      <label
        >West<input id="rf-w" v-model="w" type="text" inputmode="decimal" :class="bad('w')"
      /></label>
      <label
        >South<input id="rf-s" v-model="s" type="text" inputmode="decimal" :class="bad('s')"
      /></label>
      <label
        >East<input id="rf-e" v-model="e" type="text" inputmode="decimal" :class="bad('e')"
      /></label>
      <label
        >North<input id="rf-n" v-model="n" type="text" inputmode="decimal" :class="bad('n')"
      /></label>
      <p class="size">{{ size }}</p>
    </fieldset>
    <fieldset class="content">
      <legend>Shows</legend>
      <div class="seg">
        <button
          v-for="[k, label] in CONTENTS"
          :key="k"
          type="button"
          :data-content="k"
          :aria-pressed="content === k"
          @click="content = k"
        >
          {{ label }}
        </button>
      </div>
      <p class="hint">{{ pages }}</p>
    </fieldset>
    <div v-if="showsEarthquakes(content)" class="row2">
      <label class="field">
        <span>Magnitude floor</span>
        <input id="rf-mag" v-model="mag" type="text" inputmode="decimal" :class="bad('mag')" />
      </label>
      <label class="field">
        <span>Window, days</span>
        <input id="rf-days" v-model="days" type="text" inputmode="numeric" :class="bad('days')" />
      </label>
    </div>
    <ul v-if="messages.length > 0" class="errs" role="alert">
      <li v-for="m in messages" :key="m" class="err">{{ m }}</li>
    </ul>
    <div class="acts">
      <button type="submit" class="rf-save primary">Save</button>
      <button type="button" class="rf-cancel" @click="emit('cancel')">Cancel</button>
      <ConfirmButton
        v-if="editId !== null"
        class="rf-delete"
        label="Delete"
        @confirm="remove(editId)"
      />
    </div>
  </form>
</template>
