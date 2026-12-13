<script setup lang="ts">
import {
  boxesOverlap,
  inBox,
  lonSpan,
  myRegionErrors,
  showsEarthquakes,
  showsVolcanoes,
  type BBox,
  type FaultChoice,
  type MyRegion,
  type MyRegionDraft,
  type MyRegionErrors,
  type RegionContent,
  type VolcanoChoice,
} from "@tectonic/shared";
import { computed, onUnmounted, ref, shallowRef, watch } from "vue";
import {
  FAULT_DATA_BOX,
  faultLabel,
  faultsInBox,
  loadFaultFeatures,
  type FaultFeature,
} from "../lib/faults.js";
import { API, REGION_DRAFT, useInjected, VOLCANOES } from "../lib/keys.js";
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
const f0 = props.initial.faults;
const fmode = ref<FaultChoice["mode"]>(f0.mode);
const faultIds = ref<string[]>(f0.mode === "near" ? [...f0.ids] : []);
const km = ref(text(f0.mode === "near" ? f0.km : 10));
const v0 = props.initial.volcanoes;
const vmode = ref<VolcanoChoice["mode"]>(v0.mode);
const volcanoIds = ref<number[]>(v0.mode === "chosen" ? [...v0.ids] : []);

const num = (v: string): number => (v.trim() === "" ? Number.NaN : Number(v));
const draft = computed<MyRegion | MyRegionDraft>(() => ({
  ...props.initial,
  name: name.value,
  bbox: { minLon: num(w.value), minLat: num(s.value), maxLon: num(e.value), maxLat: num(n.value) },
  content: content.value,
  minMag: num(mag.value),
  days: num(days.value),
  faults:
    fmode.value === "near"
      ? { mode: "near", ids: faultIds.value, km: num(km.value) }
      : { mode: "all" },
  volcanoes: vmode.value === "chosen" ? { mode: "chosen", ids: volcanoIds.value } : { mode: "all" },
}));
/** The box as typed when it can be drawn: every edge a number, some width and some height. */
const drawable = computed<BBox | null>(() => {
  const b = draft.value.bbox;
  const finite = [b.minLon, b.minLat, b.maxLon, b.maxLat].every(Number.isFinite);
  return finite && b.minLon !== b.maxLon && b.minLat < b.maxLat ? b : null;
});
// The map shows and edits the same box: typing redraws it, drawing refills the fields.
const shared = useInjected(REGION_DRAFT);
const sameBox = (a: BBox, b: BBox | null): boolean =>
  b !== null &&
  a.minLon === b.minLon &&
  a.minLat === b.minLat &&
  a.maxLon === b.maxLon &&
  a.maxLat === b.maxLat;
/** The last complete box, so the pickers hold still while an edge is half-typed. */
const lastBox = shallowRef<BBox>(props.initial.bbox);
watch(
  drawable,
  (b) => {
    if (b === null) return;
    lastBox.value = b;
    shared.set(b);
  },
  { immediate: true },
);
watch(shared.box, (b) => {
  if (b === null || sameBox(b, drawable.value)) return;
  w.value = text(b.minLon);
  s.value = text(b.minLat);
  e.value = text(b.maxLon);
  n.value = text(b.maxLat);
});
onUnmounted(() => {
  shared.set(null);
});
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
// Fault picking: only where the box reaches the West Coast trace file (#10, #11).
const api = useInjected(API);
const allFaults = shallowRef<FaultFeature[]>([]);
const faultsFailed = ref(false);
const canPickFaults = computed(() => boxesOverlap(lastBox.value, FAULT_DATA_BOX));
watch(
  () => canPickFaults.value && fmode.value === "near",
  (want) => {
    if (!want || allFaults.value.length > 0) return;
    loadFaultFeatures(api)
      .then((list) => {
        allFaults.value = list;
      })
      .catch(() => {
        faultsFailed.value = true;
      });
  },
  { immediate: true },
);
const faultQuery = ref("");
/** The traces in the box, plus any already chosen, matched by name and sorted. */
const faultChoices = computed(() => {
  const inside = faultsInBox(allFaults.value, lastBox.value);
  const chosen = allFaults.value.filter((f) => faultIds.value.includes(f.properties.id));
  const q = faultQuery.value.trim().toLowerCase();
  // The file splits a section into one piece per age and certainty class; list each section once.
  const rows = new Map<string, { label: string; ids: string[]; sense: string | null }>();
  for (const f of new Set([...inside, ...chosen])) {
    const label = faultLabel(f.properties);
    const row = rows.get(label);
    if (row === undefined) {
      rows.set(label, { label, ids: [f.properties.id], sense: f.properties.sense });
    } else row.ids.push(f.properties.id);
  }
  return [...rows.values()]
    .filter((r) => r.label.toLowerCase().includes(q))
    .sort((a, b) => a.label.localeCompare(b.label));
});
function toggleFault(ids: readonly string[], on: boolean): void {
  const rest = faultIds.value.filter((x) => !ids.includes(x));
  faultIds.value = on ? [...rest, ...ids] : rest;
}

// Volcano picking: the Holocene volcanoes in the box, and picks the box has since left (#13, #14).
const volcStore = useInjected(VOLCANOES);
watch(
  () => showsVolcanoes(content.value) && vmode.value === "chosen",
  (want) => {
    if (want) void volcStore.load();
  },
  { immediate: true },
);
const volcanoQuery = ref("");
const volcanoChoices = computed(() => {
  const b = lastBox.value;
  const q = volcanoQuery.value.trim().toLowerCase();
  return volcStore.volcanoes.value
    .map((v) => ({ v, inside: inBox(v.lon, v.lat, b) }))
    .filter(({ v, inside }) => inside || volcanoIds.value.includes(v.number))
    .filter(({ v }) => v.name.toLowerCase().includes(q))
    .sort((a, b) => a.v.name.localeCompare(b.v.name));
});
function toggleVolcano(n: number, on: boolean): void {
  volcanoIds.value = on ? [...volcanoIds.value, n] : volcanoIds.value.filter((x) => x !== n);
}
const checked = (ev: Event): boolean => ev.target instanceof HTMLInputElement && ev.target.checked;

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
      <p class="hint span2">
        The map, table and charts open on this window. The live feed is M2.5+ worldwide; a lower
        floor adds events only where the catalogue was backfilled below it.
      </p>
    </div>
    <fieldset v-if="showsEarthquakes(content)" class="picker faultpick">
      <legend>Earthquakes</legend>
      <template v-if="canPickFaults">
        <div class="seg">
          <button
            type="button"
            data-fmode="all"
            :aria-pressed="fmode === 'all'"
            @click="fmode = 'all'"
          >
            All in the box
          </button>
          <button
            type="button"
            data-fmode="near"
            :aria-pressed="fmode === 'near'"
            @click="fmode = 'near'"
          >
            Near chosen faults
          </button>
        </div>
        <template v-if="fmode === 'near'">
          <label class="inline"
            >Within
            <input id="rf-km" v-model="km" type="text" inputmode="decimal" :class="bad('km')" />
            km of the trace</label
          >
          <input
            id="rf-fq"
            v-model="faultQuery"
            type="search"
            placeholder="Search faults"
            aria-label="Search faults"
          />
          <p v-if="faultsFailed" class="hint">The fault traces could not be loaded.</p>
          <div class="pick-list faultlist" :class="{ bad: bad('faults') !== '' }">
            <label v-for="f in faultChoices" :key="f.label">
              <input
                type="checkbox"
                :data-fault="f.ids[0]"
                :checked="f.ids.every((id) => faultIds.includes(id))"
                @change="toggleFault(f.ids, checked($event))"
              />
              <span class="fname">{{ f.label }}</span>
              <small>{{ f.sense ?? "" }}</small>
            </label>
          </div>
          <p class="hint">
            Distance is from the epicentre to the mapped surface trace and ignores dip, so deeper
            events on a dipping fault can fall outside it.
          </p>
        </template>
      </template>
      <p v-else class="hint faultnote">
        All earthquakes in the box. Choosing faults covers the West Coast US fault data only for
        now.
      </p>
    </fieldset>
    <fieldset v-if="showsVolcanoes(content)" class="picker volcpick">
      <legend>Volcanoes</legend>
      <div class="seg">
        <button
          type="button"
          data-vmode="all"
          :aria-pressed="vmode === 'all'"
          @click="vmode = 'all'"
        >
          All in the box
        </button>
        <button
          type="button"
          data-vmode="chosen"
          :aria-pressed="vmode === 'chosen'"
          @click="vmode = 'chosen'"
        >
          Chosen volcanoes
        </button>
      </div>
      <template v-if="vmode === 'chosen'">
        <input
          id="rf-vq"
          v-model="volcanoQuery"
          type="search"
          placeholder="Search volcanoes"
          aria-label="Search volcanoes"
        />
        <div class="pick-list volclist" :class="{ bad: bad('volcanoes') !== '' }">
          <label v-for="c in volcanoChoices" :key="c.v.number" :class="{ out: !c.inside }">
            <input
              type="checkbox"
              :data-volcano="c.v.number"
              :checked="volcanoIds.includes(c.v.number)"
              @change="toggleVolcano(c.v.number, checked($event))"
            />
            <span class="vname">{{ c.v.name }}</span>
            <small>{{ c.inside ? c.v.country : "outside the box · not shown" }}</small>
          </label>
        </div>
      </template>
    </fieldset>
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
