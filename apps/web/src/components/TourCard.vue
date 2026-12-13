<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from "vue";
import { SETTINGS, useInjected } from "../lib/keys.js";
import { groupOf, TOUR, tourTitle, type TourStep } from "../lib/tour.js";
import {
  dockOf,
  inView,
  SPOT_PAD,
  targetElements,
  TRACK_MS,
  unionBox,
  type Box,
  type Dock,
} from "../lib/tour-target.js";

/**
 * The running tour: a spotlight on the step's targets (a cut-out in a dimmed window that never
 * takes the pointer, so the app stays usable) and the step card, docked at the top or bottom of
 * the window away from the targets.
 */

/** Lookups without a target before the card says the step's part is not on screen. */
const MISS_AFTER = 3;

const tour = useInjected(TOUR);
const active = tour.active;
const settings = useInjected(SETTINGS);
/** The step's line for the reader's settings (a Labs feature they have on), or null. */
const extraOf = (step: TourStep): string | null =>
  step.extra === undefined ? null : step.extra(settings.current.value);
const box = ref<Box | null>(null);
const misses = ref(0);
const next = ref<HTMLButtonElement | null>(null);
let scrolled = false;
let timer: ReturnType<typeof setInterval> | null = null;

/** The step on show; a new one (even the same step restarted) resets the lookups. */
const stepKey = computed(() => {
  const a = active.value;
  return a === null ? null : { targets: a.step.targets };
});
let targets: readonly string[] = [];
/** Where the card sits; it moves only when it would cover the step's targets. */
const dock = ref<Dock>("bottom");
const card = ref<HTMLElement | null>(null);
const missing = computed(
  () =>
    active.value !== null &&
    active.value.step.targets.length > 0 &&
    box.value === null &&
    misses.value >= MISS_AFTER,
);
/** Below this size, in css pixels each way, a spotlit control pulses so it is not missed. */
const SMALL_SPOT_PX = 64;
const small = computed(() => {
  const b = box.value;
  return b !== null && b.right - b.left < SMALL_SPOT_PX && b.bottom - b.top < SMALL_SPOT_PX;
});
const spot = computed(() => {
  const b = box.value;
  if (b === null) return null;
  return {
    left: `${String(b.left - SPOT_PAD)}px`,
    top: `${String(b.top - SPOT_PAD)}px`,
    width: `${String(b.right - b.left + 2 * SPOT_PAD)}px`,
    height: `${String(b.bottom - b.top + 2 * SPOT_PAD)}px`,
  };
});

/** The Field manual chapter of the deep dive a step's link leads to, so the card can say where else to find it. */
const detourDeep = computed(() => {
  const to = active.value?.step.detour?.tour;
  return tour.tours.find((x) => x.id === to)?.deep?.area ?? null;
});

/** Next, or on the last step Done, or the way back from a side path. */
const nextLabel = computed(() => {
  const a = active.value;
  if (a === null || a.index < a.tour.steps.length - 1) return "Next";
  return a.parent === null ? "Done" : `Back to ${tourTitle(a.parent)}`;
});

function track(): void {
  const els = targetElements(targets);
  const b = unionBox(els);
  box.value = b;
  const c = card.value;
  if (c !== null) {
    dock.value = dockOf(
      b,
      dock.value,
      { width: c.offsetWidth, height: c.offsetHeight },
      { width: window.innerWidth, height: window.innerHeight },
    );
  }
  if (b === null) {
    misses.value++;
    return;
  }
  if (scrolled) return;
  scrolled = true;
  const first = els[0];
  if (first !== undefined && !inView(b, window.innerWidth, window.innerHeight)) {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    first.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
  }
}

function onKey(e: KeyboardEvent): void {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === "Escape") {
    void tour.exit();
    return;
  }
  const t = e.target;
  if (t instanceof HTMLElement && t.closest("input, select, textarea, [contenteditable]") !== null)
    return;
  if (e.key === "ArrowRight") void tour.next();
  else if (e.key === "ArrowLeft") void tour.back();
}

function stop(): void {
  if (timer !== null) clearInterval(timer);
  timer = null;
  document.removeEventListener("keydown", onKey);
}

watch(stepKey, (step, was) => {
  scrolled = false;
  misses.value = 0;
  box.value = null;
  if (step === null) {
    stop();
    return;
  }
  targets = step.targets;
  void nextTick(track);
  if (was === null) {
    timer = setInterval(track, TRACK_MS);
    document.addEventListener("keydown", onKey);
    void nextTick(() => next.value?.focus());
  }
});
onUnmounted(stop);
</script>

<template>
  <div v-if="active !== null" class="tour">
    <div
      v-if="spot !== null"
      class="tourspot"
      :class="{ small }"
      :style="spot"
      aria-hidden="true"
    ></div>
    <div v-else class="tourdim" aria-hidden="true"></div>
    <section
      ref="card"
      class="tourcard"
      :class="dock"
      role="dialog"
      aria-labelledby="tour-title"
      aria-describedby="tour-body"
    >
      <header class="tourhead">
        <span class="tourkind" :class="groupOf(active.tour)">{{
          groupOf(active.tour) === "deep" ? "Deep dive" : "Quick tour"
        }}</span>
        <span class="tourpath"
          ><template v-if="active.parent !== null">{{ tourTitle(active.parent) }} › </template
          >{{ tourTitle(active.tour) }} · {{ active.index + 1 }} of
          {{ active.tour.steps.length }}</span
        >
        <button type="button" class="tourexit" @click="tour.exit()">Exit tour</button>
      </header>
      <h2 id="tour-title" aria-live="polite">{{ active.step.title }}</h2>
      <p id="tour-body">{{ active.step.body }}</p>
      <p v-if="extraOf(active.step) !== null" class="tourextra">{{ extraOf(active.step) }}</p>
      <p v-if="active.step.tryIt !== undefined" class="tourtry">
        <b>Try it.</b> {{ active.step.tryIt }}
      </p>
      <p v-if="missing" class="tourmiss">This part is not on screen right now.</p>
      <button
        v-if="tour.following.value !== null"
        type="button"
        class="tourdetour"
        @click="tour.continueOn()"
      >
        Continue to {{ tour.following.value.title }} →
      </button>
      <button
        v-if="active.step.detour !== undefined"
        type="button"
        class="tourdetour"
        @click="tour.detour()"
      >
        {{ active.step.detour.label }} →
      </button>
      <p v-if="detourDeep !== null" class="tourmore">
        Also in the <span class="tourkind deep">Field manual</span>, in the chapter
        {{ detourDeep }}.
      </p>
      <footer class="tourfoot">
        <div class="tourdots">
          <button
            v-for="(s, i) in active.tour.steps"
            :key="s.id"
            type="button"
            class="tourdot"
            :aria-label="`Step ${String(i + 1)}: ${s.title}`"
            :aria-current="i === active.index ? 'step' : undefined"
            @click="tour.goTo(i)"
          ></button>
        </div>
        <button
          type="button"
          class="tourbtn"
          :disabled="active.index === 0 && active.parent === null"
          @click="tour.back()"
        >
          Back
        </button>
        <button ref="next" type="button" class="tourbtn primary" @click="tour.next()">
          {{ nextLabel }}
        </button>
      </footer>
    </section>
  </div>
</template>
