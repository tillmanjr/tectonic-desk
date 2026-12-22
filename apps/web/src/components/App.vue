<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted, provide, ref, watch, watchEffect } from "vue";
import { useRoute, useRouter, type LocationQuery } from "vue-router";
import ActiveEarthPage from "./ActiveEarthPage.vue";
import DetailPanel from "./DetailPanel.vue";
import EarthquakesPage from "./EarthquakesPage.vue";
import HelpMenu from "./HelpMenu.vue";
import ManualPage from "./ManualPage.vue";
import MarksOverlay from "./MarksOverlay.vue";
import PageSkeleton from "./PageSkeleton.vue";
import HeaderIcon from "./HeaderIcon.vue";
import ManualButton from "./ManualButton.vue";
import PageSwitch from "./PageSwitch.vue";
import RegionForm from "./RegionForm.vue";
import RegionTabs from "./RegionTabs.vue";
import SettingsMenu from "./SettingsMenu.vue";
import SpacePage from "./SpacePage.vue";
import SpaceStatus from "./SpaceStatus.vue";
import StatusLine from "./StatusLine.vue";
import TourCard from "./TourCard.vue";
import TourOffer from "./TourOffer.vue";
import TourReturn from "./TourReturn.vue";
import VolcanoDetail from "./VolcanoDetail.vue";
import VolcanoesPage from "./VolcanoesPage.vue";
import { createApiClient } from "../lib/api.js";
import { clearBeachballCache } from "../lib/beachball.js";
import { createCatalog, EVENT_LIMIT } from "../lib/catalog.js";
import { createClock } from "../lib/clock.js";
import {
  dateBoundsFor,
  filterQuery,
  parseFilter,
  rangeInstants,
  resolveDates,
  defaultDaysFor,
  type EventFilter,
} from "../lib/filters.js";
import type { Zone } from "../lib/format.js";
import {
  API,
  AURORA,
  CATALOG,
  CLOCK,
  MARKS,
  MARKS_NAV,
  MY_REGIONS,
  NOTICE,
  REGION_DRAFT,
  SECTION,
  CENTRE,
  SET_CENTRE,
  SELECT,
  SELECT_VOLCANO,
  SET_FILTER,
  SET_SECTION,
  SET_SPACE_RANGE,
  SET_VOLCANO_FILTER,
  PINS,
  SETTINGS,
  SPACE,
  STATUS,
  THEME,
  VOLCANOES,
  ZONE,
  type MarksMode,
  type MarksNav,
} from "../lib/keys.js";
import { createAuroraStore } from "../lib/aurora.js";
import { GLOSSARY_CHAPTER, TERM_OPEN_EVENT } from "../lib/glossary.js";
import { chaptersOf, MANUAL, manualHash, parseManualHash, type ManualNav } from "../lib/manual.js";
import { hereTarget } from "../lib/marks-nav.js";
import { ALL_GROUP, createMarks, MARK_TERMS } from "../lib/marks.js";
import {
  copyOf,
  createMyRegions,
  fitsPage,
  newDraft,
  toApiRegion,
  type RegionPage,
} from "../lib/my-regions.js";
import { isMyRegionId, type MyRegion, type MyRegionDraft } from "@tectonic/shared";
import { createNotice } from "../lib/notice.js";
import { createRegionDraft } from "../lib/region-draft.js";
import { mustRef } from "../lib/dom.js";
import { watchOneLine } from "../lib/header-fit.js";
import { faultLabel, loadFaultFeatures } from "../lib/faults.js";
import { nearFaults } from "../lib/near-faults.js";
import { centreQuery, parseCentre } from "../lib/centre.js";
import { parseSection, sectionQuery, type Section } from "../lib/section.js";
import { createPins } from "../lib/pins.js";
import { createSettings } from "../lib/settings.js";
import { THEATER_DETAILS } from "../lib/theater.js";
import {
  createSpaceStore,
  parseSpaceRange,
  spaceRangeQuery,
  type SpaceRange,
} from "../lib/space.js";
import { createStatusPoll } from "../lib/status.js";
import { createTheme } from "../lib/theme.js";
import { createTour, createTourProgress, TOUR, TOUR_PROGRESS } from "../lib/tour.js";
import { TOURS } from "../lib/tour-catalog.js";
import { DEMO_GROUP_NAME, EXAMPLE_MARKS } from "../lib/tour-steps.js";
import {
  createVolcanoStore,
  parseVolcanoFilter,
  volcanoFilterQuery,
  type VolcanoFilter,
} from "../lib/volcanoes.js";
import { hasVolcanoes, pageOf, pagePath, type Page } from "../router.js";
import { vHint } from "../lib/hint.js";
import { createSummaryFold, SUMMARY } from "../lib/summary-fold.js";

const api = inject(API, null) ?? createApiClient((input, init) => fetch(input, init));
const clock = inject(CLOCK, null) ?? createClock();
const theme = inject(THEME, null) ?? createTheme();
const settings = inject(SETTINGS, null) ?? createSettings();
const marks = inject(MARKS, null) ?? createMarks();
const pins = inject(PINS, null) ?? createPins();
const myRegions = inject(MY_REGIONS, null) ?? createMyRegions();
const notice = createNotice();
const now = (): Date => clock.now.value;
const catalog = createCatalog(api, now);
const volcanoes = createVolcanoStore(api, now);
const space = createSpaceStore(api, now);
const aurora = createAuroraStore(api);
const status = createStatusPoll(api, now, () => {
  void catalog.refetch();
  if (hasVolcanoes(page.value)) void volcanoes.refreshLive();
});

provide(API, api);
provide(CLOCK, clock);
provide(THEME, theme);
provide(SETTINGS, settings);
provide(MARKS, marks);
provide(PINS, pins);
provide(MY_REGIONS, myRegions);
provide(REGION_DRAFT, createRegionDraft());
provide(NOTICE, notice);
provide(CATALOG, catalog);
provide(STATUS, status);
provide(VOLCANOES, volcanoes);
provide(SPACE, space);
provide(AURORA, aurora);
provide(SELECT, select);
provide(SET_FILTER, setFilter);
provide(SELECT_VOLCANO, selectVolcano);
provide(SET_VOLCANO_FILTER, setVolcanoFilter);
// The summary shows while a tour runs, so its steps find the tiles and cards.
provide(
  SUMMARY,
  createSummaryFold(settings, clock, () => tour.active.value !== null),
);

const route = useRoute();
const router = useRouter();
const { region, error, truncated } = catalog;
const zone = computed<Zone>(() => (route.query.tz === "local" ? "local" : "utc"));
provide(ZONE, zone);

const page = computed(() => pageOf(route.meta.page));
/** The Field manual stands outside the four pages; `page` still names one for the stores. */
const inManual = computed(() => route.meta.manual === true);
/** The reader's card rows and summary fold, in the stored form `pageShell` reads, for the skeleton. */
const shellSettings = computed(() =>
  JSON.stringify({
    cardRows: settings.current.value.cardRows,
    summaryHiddenAt: settings.current.value.summaryHiddenAt,
  }),
);

/** Query keys that address the marks overlay; never part of a saved view. */
const OVERLAY_KEYS = ["marks", "show"];
const withoutOverlay = (q: LocationQuery): LocationQuery =>
  Object.fromEntries(Object.entries(q).filter(([k]) => !OVERLAY_KEYS.includes(k)));
/** The query as flat strings: repeated keys keep their first value, which a saved view never has anyway. */
const flatQuery = (q: LocationQuery): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(q)) {
    const first = Array.isArray(v) ? v[0] : v;
    if (typeof first === "string") out[k] = first;
  }
  return out;
};
const viewUrl = computed(
  () => router.resolve({ path: route.path, query: withoutOverlay(route.query) }).fullPath,
);
const routeRegion = computed(() => {
  const p = route.params.region;
  return typeof p === "string" && p !== "" ? p : "global";
});
const overlay = computed(() => {
  const g = route.query.marks;
  if (typeof g !== "string" || g === "") return null;
  const show = route.query.show;
  const mode: MarksMode = show === "panels" || show === "matrix" ? show : "list";
  return { group: g, mode };
});
const listQuery = (group: string): LocationQuery => ({
  ...withoutOverlay(route.query),
  marks: group,
});
const nav: MarksNav = {
  viewUrl,
  overlay,
  open: (group = ALL_GROUP) => void router.push({ query: listQuery(group) }),
  list: (group) => void router.push({ query: listQuery(group) }),
  show: (group) => void router.push({ query: { ...listQuery(group), show: "panels" } }),
  compare: (group) => void router.push({ query: { ...listQuery(group), show: "matrix" } }),
  close: () => void router.replace({ query: withoutOverlay(route.query) }),
  goTo: (url) => void router.push(url),
  openHere: (mark) => {
    const t = hereTarget(
      page.value,
      routeRegion.value,
      flatQuery(withoutOverlay(route.query)),
      mark,
    );
    void router.push(t.url);
    if (t.switched) notice.post("Switching to Active Earth");
  },
};
provide(MARKS_NAV, nav);
const routeEvent = computed(() => {
  const q = route.query.event;
  return typeof q === "string" ? q : null;
});
const routeVolcano = computed(() => {
  const q = route.query.volcano;
  const n = typeof q === "string" ? Number(q) : NaN;
  return Number.isInteger(n) && n > 0 ? n : null;
});
const routeFilter = computed(() =>
  parseFilter(route.query, region.value?.minMag ?? 0, dateBoundsFor(clock.now.value, zone.value)),
);
/** The window the route asks for: explicit dates, else the default trailing days up to today. */
const routeRange = computed(() =>
  rangeInstants(
    resolveDates(routeFilter.value, clock.now.value, zone.value, defaultDaysFor(region.value)),
    zone.value,
  ),
);
const routeVolcanoFilter = computed(() => parseVolcanoFilter(route.query));
const routeSpaceRange = computed(() => parseSpaceRange(route.query));
/** The range as its route keys, so a watch fires only when the range itself changes. */
const routeSpaceKey = computed(() => JSON.stringify(spaceRangeQuery(routeSpaceRange.value)));

/** The page as region tabs see it; Space has no region, so its hidden tabs list everything. */
const regionPage = computed<RegionPage>(() => (page.value === "space" ? "active" : page.value));
/** Settings → Labs → Custom regions; off by default. */
const customRegionsOn = computed(() => settings.current.value.labs.customRegions);
/** Why a custom region in the route can't open on this page, or null when it can. */
function refusal(id: string): string | null {
  if (!isMyRegionId(id)) return null;
  if (!customRegionsOn.value) return "Custom regions are off (Settings → Labs).";
  const r = myRegions.find(id);
  if (r === undefined) {
    return "That region is saved on another device. Import it here to use it.";
  }
  if (fitsPage(r.content, regionPage.value)) return null;
  return `${r.name} shows ${r.content} only, so this page opened at Global.`;
}
async function applyRegion(id: string): Promise<void> {
  const why = refusal(id);
  if (why !== null) {
    notice.post(why, 6000);
    await router.replace(pagePath(page.value, "global"));
    return;
  }
  const ok = await catalog.setRegion(id);
  if (!ok && catalog.regions.value.length > 0) {
    await router.replace(pagePath(page.value, "global"));
    return;
  }
  if (ok) myRegions.used(id);
}
async function boot(): Promise<void> {
  await catalog.init();
  catalog.setRange(routeRange.value);
  await applyRegion(routeRegion.value);
  catalog.select(routeEvent.value);
  catalog.setFilter(routeFilter.value);
  volcanoes.setRegion(region.value);
  volcanoes.setFilter(routeVolcanoFilter.value);
  volcanoes.select(routeVolcano.value);
  if (hasVolcanoes(page.value)) await volcanoes.load();
}
/** The space stores run only while their page is open; they read nothing the other pages need. */
function syncSpace(p: Page): void {
  if (p === "space") {
    space.start();
    aurora.start();
  } else {
    space.stop();
    aurora.stop();
  }
}
/** Query keys that belong to one page's selection; dropped when moving between pages or regions. */
const SELECTION_KEYS = ["event", "volcano"];
const withoutSelection = () =>
  Object.fromEntries(Object.entries(route.query).filter(([k]) => !SELECTION_KEYS.includes(k)));
function pickRegion(id: string): void {
  void router.push({ path: pagePath(page.value, id), query: withoutSelection() });
}
function pickPage(p: Page): void {
  if (p === page.value) return;
  void router.push({ path: pagePath(p, routeRegion.value), query: withoutSelection() });
}
function setFilter(f: EventFilter): void {
  void router.replace({ query: { ...route.query, ...filterQuery(f) } });
}
function setVolcanoFilter(f: VolcanoFilter): void {
  void router.replace({ query: { ...route.query, ...volcanoFilterQuery(f) } });
}
function setSpaceRange(r: SpaceRange): void {
  void router.replace({ query: { ...route.query, ...spaceRangeQuery(r) } });
}
provide(SET_SPACE_RANGE, setSpaceRange);
const routeSection = computed(() => parseSection(route.query.section));
provide(SECTION, routeSection);
function setSection(s: Section | null): void {
  void router.replace({
    query: { ...route.query, section: s === null ? undefined : sectionQuery(s) },
  });
}
provide(SET_SECTION, setSection);
const routeCentre = computed(() => parseCentre(route.query.lon));
provide(CENTRE, routeCentre);
function setCentre(lon: number): void {
  void router.replace({ query: { ...route.query, lon: centreQuery(lon) } });
}
provide(SET_CENTRE, setCentre);

/** The largest event in the window the catalogue holds, for the orientation's detail step. */
function largestEvent(): string | null {
  let best: { id: string; mag: number } | null = null;
  for (const e of catalog.filtered.value) {
    if (e.mag !== null && (best === null || e.mag > best.mag)) best = { id: e.id, mag: e.mag };
  }
  return best?.id ?? null;
}
const tourProgress = inject(TOUR_PROGRESS, null) ?? createTourProgress();
/** Takes the tour's example marks out of the reader's marks, if any are in. */
function clearDemoMarks(): void {
  const demo = tourProgress.doc.value.demo;
  if (demo === null) return;
  for (const id of demo.marks) marks.remove(id);
  marks.removeGroup(demo.group);
  tourProgress.setDemo(null);
}
/** The example marks' group, made with its marks on first use; a remembered one is reused. */
function demoMarks(): string {
  const had = tourProgress.doc.value.demo;
  if (had !== null && marks.groups.value.some((g) => g.id === had.group)) return had.group;
  clearDemoMarks();
  const group = marks.addGroup(DEMO_GROUP_NAME);
  const ids = EXAMPLE_MARKS.map((draft) => {
    const m = marks.add(draft);
    marks.setMember(m.id, group.id, true);
    return m.id;
  });
  tourProgress.setDemo({ group: group.id, marks: ids });
  return group.id;
}
// A page left in the middle of the Marks tour left its examples behind; take them out.
clearDemoMarks();
const tour = createTour(TOURS, tourProgress, {
  page: () => page.value,
  goPage: async (p) => {
    await router.replace({ path: pagePath(p, routeRegion.value), query: withoutSelection() });
  },
  selectLargest: () => {
    select(largestEvent());
  },
  go: async (url) => {
    await router.replace(url);
  },
  clearSelection: () => {
    select(null);
  },
  setSection,
  location: () => route.fullPath,
  restore: async (to) => {
    await router.replace(to);
  },
  demoMarks,
  clearDemoMarks,
});
provide(TOUR, tour);
/** The reader's last view of the desk, which a tour taken from the manual runs in. */
const lastView = ref("/active");
watch(
  () => route.fullPath,
  (p) => {
    if (!inManual.value) lastView.value = p;
  },
  { immediate: true },
);
const manualChapters = chaptersOf(TOURS);
/** The entry a term on the desk opened, with the view to go back to. */
const fromDesk = ref<{ term: string; view: string } | null>(null);
watch(inManual, (on) => {
  if (!on) fromDesk.value = null;
});
const manual: ManualNav = {
  open: inManual,
  at: computed(() => parseManualHash(route.hash, manualChapters)),
  show: (chapter = "intro", card = null) => {
    const to = `/manual${manualHash(chapter, card)}`;
    if (inManual.value) void router.replace(to);
    else void router.push(to);
  },
  take: (id, step, chapter) => {
    void tour.start(id, step, {
      view: lastView.value,
      returnTo: `/manual${manualHash(chapter, id)}`,
    });
  },
  fromDesk: computed(() => fromDesk.value),
  backToDesk: (view) => {
    void router.push(view);
  },
};
provide(MANUAL, manual);
/**
 * The glossary settings sit on the document's root, since the panels are siblings of the page,
 * not inside it: the underline class, and the trigger every linked term reads when it is used.
 */
watchEffect(() => {
  const root = document.documentElement;
  root.classList.toggle("gunder", settings.current.value.glossaryUnderlines);
  root.classList.toggle(THEATER_DETAILS, settings.current.value.theaterDetails);
  root.dataset.glossaryOpen = settings.current.value.glossaryOpen;
});
/** A linked term asked for its Glossary entry. */
function openTerm(ev: Event): void {
  if (ev instanceof CustomEvent && typeof ev.detail === "string") {
    // a term inside the manual keeps the way back to where the reader first came from
    if (!inManual.value) fromDesk.value = { term: ev.detail, view: route.fullPath };
    manual.show(GLOSSARY_CHAPTER, ev.detail);
  }
}
/** A plain visit (no query) may be offered the tour; a shared link goes straight to what it names. */
const plainVisit = Object.keys(route.query).length === 0;
function toggleZone(): void {
  const query = { ...route.query };
  if (zone.value === "utc") query.tz = "local";
  else delete query.tz;
  void router.replace({ query });
}
function select(id: string | null): void {
  const query = { ...route.query };
  if (id === null) delete query.event;
  else {
    query.event = id;
    delete query.volcano;
  }
  void router.replace({ query });
}
function selectVolcano(number: number | null): void {
  const query = { ...route.query };
  if (number === null) delete query.volcano;
  else {
    query.volcano = String(number);
    delete query.event;
  }
  void router.replace({ query });
}
function retry(): void {
  if (catalog.regions.value.length === 0) void boot();
  else void catalog.refetch();
}

watch([routeRegion, page, customRegionsOn], ([id]) => {
  void applyRegion(id);
});
watch(
  myRegions.list,
  (list) => {
    catalog.setMine(list.map(toApiRegion));
  },
  { immediate: true },
);

/**
 * What the active reader's region narrows the lists to: its chosen volcanoes, and quakes within
 * its distance of its chosen faults (the traces load once, on first need).
 */
let scopeSeq = 0;
async function applyMyScope(): Promise<void> {
  const token = ++scopeSeq;
  const r = myRegions.find(region.value?.id ?? "");
  volcanoes.setChosen(r?.volcanoes.mode === "chosen" ? r.volcanoes.ids : null);
  const f = r?.faults ?? { mode: "all" };
  if (f.mode === "all") {
    catalog.setScope(null);
    return;
  }
  try {
    const traces = (await loadFaultFeatures(api)).filter((t) => f.ids.includes(t.properties.id));
    if (token !== scopeSeq) return;
    const near = nearFaults(traces, f.km);
    // Sections, as the form lists them; the file splits one into pieces by style class.
    const n = new Set(traces.map((t) => faultLabel(t.properties))).size;
    catalog.setScope({
      label: `near ${String(n)} fault${n === 1 ? "" : "s"} · ${String(f.km)} km`,
      faultIds: f.ids,
      keep: (e) => near(e.longitude, e.latitude),
    });
  } catch (e) {
    console.error("fault traces failed to load", e);
    catalog.setScope(null);
  }
}
watch([region, myRegions.list], () => void applyMyScope(), { immediate: true });

/** The region form's starting point while it is open: a new draft, or a copy of one being edited. */
const editingRegion = ref<MyRegion | MyRegionDraft | null>(null);
// Turning Custom regions off closes the region form along with the tabs.
watch(customRegionsOn, (on) => {
  if (!on) editingRegion.value = null;
});
function createRegion(): void {
  editingRegion.value = newDraft(region.value?.bbox ?? null, routeCentre.value);
}
function editRegion(id: string): void {
  const r = myRegions.find(id);
  if (r !== undefined) editingRegion.value = copyOf(r);
}
function saveRegion(d: MyRegion | MyRegionDraft): void {
  const saved = myRegions.save(d);
  editingRegion.value = null;
  const p = fitsPage(saved.content, regionPage.value)
    ? page.value
    : saved.content === "volcanoes"
      ? "volcanoes"
      : "earthquakes";
  void router.push({ path: pagePath(p, saved.id), query: withoutSelection() });
}
function removeRegion(id: string): void {
  myRegions.remove(id);
  editingRegion.value = null;
  if (routeRegion.value === id) void router.push(pagePath(page.value, "global"));
}
watch(region, (r) => {
  volcanoes.setRegion(r);
});
watch(routeEvent, (id) => {
  catalog.select(id);
});
watch(routeVolcano, (n) => {
  volcanoes.select(n);
});
watch(routeFilter, (f) => {
  catalog.setFilter(f);
});
watch(routeVolcanoFilter, (f) => {
  volcanoes.setFilter(f);
});
watch(routeRange, (r) => {
  catalog.setRange(r);
});
watch(page, (p) => {
  if (hasVolcanoes(p)) void volcanoes.load();
  syncSpace(p);
});
watch(routeSpaceKey, () => {
  space.setRange(routeSpaceRange.value);
});
watch(theme.resolved, () => {
  clearBeachballCache();
});
/** Settings → Header buttons → Icons (docs/superpowers/specs/2026-12-22-compact-header-design.md). */
const headerIcons = computed(() => settings.current.value.headerButtons === "icons");
const markCount = computed(() => marks.marks.value.length);
const headerEl = ref<HTMLElement | null>(null);
const titleEl = ref<HTMLElement | null>(null);
const pagesEl = ref<HTMLElement | null>(null);
const regionsEl = ref<HTMLElement | null>(null);
/** True when the title, region tabs and page picker fit one line beside Help and Settings. */
const oneline = ref(false);
/** What to undo on unmount. */
const cleanups: (() => void)[] = [];
onMounted(() => {
  cleanups.push(
    watchOneLine(
      mustRef(headerEl, "header"),
      () => [
        mustRef(titleEl, "title"),
        mustRef(regionsEl, "region tabs"),
        mustRef(pagesEl, "pages"),
      ],
      (v) => {
        oneline.value = v;
      },
    ),
  );
  document.addEventListener(TERM_OPEN_EVENT, openTerm);
  clock.start();
  status.start();
  space.setRange(routeSpaceRange.value);
  syncSpace(page.value);
  void boot();
});
onUnmounted(() => {
  for (const undo of cleanups) undo();
  document.removeEventListener(TERM_OPEN_EVENT, openTerm);
  clock.stop();
  status.stop();
  space.stop();
  aurora.stop();
});
</script>

<template>
  <div class="wrap">
    <div class="topbar">
      <!-- Title, page picker and region tabs flow; Help and Settings are pinned top right. The page
           picker sits beside Help; the tabs go before it when all fits one line, else on their own. -->
      <header ref="headerEl" :class="{ oneline, icons: headerIcons }">
        <div ref="titleEl" class="hdr-left">
          <h1>Tectonic Desk<small>Earthquakes · volcanoes · space weather</small></h1>
        </div>
        <nav ref="pagesEl" class="tools pagesgrp" aria-label="Pages">
          <div class="grp">
            <PageSwitch :page="inManual ? null : page" @pick="pickPage" />
            <!-- In icons the Field manual sits against Help, after Marks. -->
            <ManualButton
              v-if="!headerIcons"
              :current="inManual"
              :icons="false"
              @open="manual.show()"
            />
            <nav class="pages marksnav" :aria-label="MARK_TERMS.title">
              <button
                v-hint="
                  headerIcons
                    ? `${MARK_TERMS.noun} · your marked ${MARK_TERMS.things}, over the current page`
                    : `Your marked ${MARK_TERMS.things}, over the current page`
                "
                type="button"
                class="marks-btn"
                data-tour="marks"
                aria-haspopup="dialog"
                :aria-label="
                  headerIcons
                    ? `${MARK_TERMS.noun}${markCount > 0 ? ` · ${String(markCount)}` : ''}`
                    : undefined
                "
                :aria-current="overlay !== null ? 'page' : undefined"
                @click="nav.open()"
              >
                <template v-if="headerIcons">
                  <HeaderIcon name="marks" /><span v-if="markCount > 0" class="hcount">{{
                    markCount
                  }}</span>
                </template>
                <template v-else>
                  {{ MARK_TERMS.noun }}{{ markCount > 0 ? ` · ${String(markCount)}` : "" }}
                </template>
              </button>
            </nav>
            <ManualButton v-if="headerIcons" :current="inManual" icons @open="manual.show()" />
          </div>
        </nav>
        <nav ref="regionsEl" class="tools regionsgrp" aria-label="Regions">
          <div class="grp">
            <!-- The Space page has no region; the tabs stay in the layout, unseen, so the page switch does not shift. -->
            <RegionTabs
              :class="{ ghost: page === 'space' || inManual }"
              :aria-hidden="page === 'space' || inManual ? 'true' : undefined"
              :page="regionPage"
              @pick="pickRegion"
              @create="createRegion"
              @edit="editRegion"
            />
          </div>
        </nav>
        <HelpMenu />
        <SettingsMenu :zone="zone" @toggle-zone="toggleZone" />
      </header>
      <SpaceStatus v-if="page === 'space'" />
      <StatusLine v-else />
    </div>
    <div v-if="error !== null" class="banner error" role="alert">
      <span>{{ error }}</span>
      <button type="button" @click="retry">Retry</button>
    </div>
    <div v-if="truncated" class="banner">
      Showing the newest {{ EVENT_LIMIT }} events; the window holds more. Narrow the window or raise
      the limit.
    </div>
    <ManualPage v-if="inManual" />
    <SpacePage v-else-if="page === 'space'" />
    <template v-else-if="region !== null">
      <EarthquakesPage v-if="page === 'earthquakes'" />
      <VolcanoesPage v-else-if="page === 'volcanoes'" />
      <ActiveEarthPage v-else />
    </template>
    <PageSkeleton v-else-if="error === null" :path="route.path" :stored="shellSettings" />
    <footer class="foot">
      <div class="credits">
        <p>
          <b>Data.</b> Earthquake parameters from the USGS ANSS Comprehensive Catalog (ComCat),
          polled every five minutes and kept in this site's own history. Mechanisms are USGS
          products (moment tensor where available, otherwise first-motion focal mechanism), drawn as
          lower-hemisphere equal-area projections with compressional quadrants shaded. Where a
          solution reports only P and T axes, the double couple is reconstructed from those axes and
          labelled as such. Tensors can lag an origin by hours. The catalogue reaches back to 1900;
          before 1973 ComCat carries the ISC-GEM and Centennial compilations, so completeness varies
          by era, and the time chart marks the breaks at 1964, 1973 and 1976.
        </p>
        <p>
          <b>Plate boundaries.</b> Bird (2003), <i>An updated digital model of plate boundaries</i>,
          G³ 4(3), 1027 (PB2002), via the fraxen/tectonicplates repository; segment class and
          relative velocity from the PB2002 step file. Basemap: Natural Earth via world-atlas and
          us-atlas.
        </p>
        <p>
          <b>Quaternary faults.</b> West Coast view: USGS
          <a href="https://www.usgs.gov/programs/earthquake-hazards/faults"
            >Quaternary Fault and Fold Database of the United States</a
          >, traces with evidence of surface deformation in the past 1.6 million years, coloured by
          age of last movement as on the USGS fault map; pieces whose ends lie within 50 m are
          joined and bends under a pixel at full zoom are dropped.
        </p>
        <p>
          <b>Volcanoes.</b> Catalogue and eruption history from the Smithsonian Institution's
          <a href="https://volcano.si.edu/">Global Volcanism Program</a>, Volcanoes of the World
          database (non-commercial use, with thanks). Alert levels and aviation colour codes from
          the <a href="https://volcanoes.usgs.gov/">USGS Volcano Hazards Program</a> and
          <a href="https://www.geonet.org.nz/volcano">GeoNet</a>; each agency's scale is shown as
          published, they are not interchangeable. Weekly activity entries from the GVP/USGS Weekly
          Volcanic Activity Report when its feed is reachable.
        </p>
        <p>
          <b>Gravity and magnetics.</b> Global free-air gravity anomaly from the Scripps marine
          gravity model v33 (Sandwell et al. 2019,
          <a href="https://doi.org/10.1016/j.asr.2019.09.011" rel="noopener" target="_blank"
            >doi:10.1016/j.asr.2019.09.011</a
          >), EGM2008 over land; West Coast isostatic residual gravity from the
          <a href="https://mrdata.usgs.gov/gravity/" rel="noopener" target="_blank"
            >USGS Digital Data Series DDS-9</a
          >
          (Kucks 1999; isostatic reduction by Simpson, Jachens and Blakely), conterminous US only.
          Total-field magnetic anomaly from EMAG2v3 (Meyer, Chulliat and Saltus 2017,
          <a href="https://doi.org/10.7289/V5H70CVX" rel="noopener" target="_blank"
            >doi:10.7289/V5H70CVX</a
          >), upward-continued to 4 km. The global grids are the 6-arc-minute copies served by the
          <a
            href="https://www.generic-mapping-tools.org/remote-datasets/"
            rel="noopener"
            target="_blank"
            >Generic Mapping Tools remote dataset server</a
          >
          (Wessel et al. 2019,
          <a href="https://doi.org/10.1029/2019GC008515" rel="noopener" target="_blank"
            >doi:10.1029/2019GC008515</a
          >), rendered here into the map projections with equalised or clipped colour ramps as each
          legend states. Topography and bathymetry along a cross-section from SRTM15+ v2.7 (Tozer et
          al. 2019,
          <a href="https://doi.org/10.1029/2019EA000658" rel="noopener" target="_blank"
            >doi:10.1029/2019EA000658</a
          >), the 3-arc-minute tiles from the same server.
        </p>
        <p>
          <b>Space weather.</b> Solar wind, planetary K index, NOAA scales, GOES X-ray and proton
          fluxes, flares and alerts from NOAA's
          <a href="https://www.spaceweather.gov/" rel="noopener" target="_blank"
            >Space Weather Prediction Center</a
          >
          (public domain), read from its data server every five minutes and kept in this site's own
          store, so the series reach back further than the hours and days SWPC itself retains. Kp
          here is SWPC's estimate from eight stations and revises until each three-hour window
          closes. The definitive Kp, ap and Ap, the daily sunspot number and the 10.7 cm flux since
          1932 come from
          <a href="https://kp.gfz.de/" rel="noopener" target="_blank">GFZ Potsdam</a>
          (CC BY 4.0; Matzka et al. 2021,
          <a href="https://doi.org/10.5880/Kp.0001" rel="noopener" target="_blank"
            >doi:10.5880/Kp.0001</a
          >), drawn as a step over SWPC's bars and dashed while still preliminary. Dst is the hourly
          index of the
          <a href="https://wdc.kugi.kyoto-u.ac.jp/" rel="noopener" target="_blank"
            >World Data Center for Geomagnetism, Kyoto</a
          >
          (<a href="https://doi.org/10.17593/14515-74000" rel="noopener" target="_blank"
            >doi:10.17593/14515-74000</a
          >, non-commercial use), read from the WDC since 1957 and relayed by SWPC for the newest
          hours, which are real-time quicklook values. The solar wind comes from whichever
          spacecraft at L1 SWPC marks active (SOLAR-1, ACE or IMAP), named on the page. The aurora
          oval is SWPC's OVATION Prime (2013) model: the probability of aurora over each 1° cell at
          the forecast time, 30 to 90 minutes after the solar wind observation, with the hemispheric
          power of the same run; three days of frames are kept here. The pictures of the Sun are the
          latest frames of NASA's
          <a href="https://sdo.gsfc.nasa.gov/" rel="noopener" target="_blank"
            >Solar Dynamics Observatory</a
          >
          (courtesy of NASA/SDO and the AIA, EVE, and HMI science teams) and the LASCO coronagraphs
          on
          <a href="https://soho.nascom.nasa.gov/" rel="noopener" target="_blank">SOHO</a>
          (ESA &amp; NASA), relayed by this site and refreshed as the observatories publish them.
        </p>
      </div>
      <p class="byline">
        Built for Barbara by
        <a href="https://github.com/tillmanjr" rel="author noopener" target="_blank">Tillman</a>
      </p>
    </footer>
  </div>
  <DetailPanel />
  <VolcanoDetail v-if="hasVolcanoes(page)" />
  <MarksOverlay v-if="overlay !== null" />
  <RegionForm
    v-if="editingRegion !== null"
    :key="'id' in editingRegion ? editingRegion.id : 'new'"
    :initial="editingRegion"
    @save="saveRegion"
    @cancel="editingRegion = null"
    @remove="removeRegion"
  />
  <TourOffer :eligible="plainVisit" :location="route.fullPath" />
  <TourCard />
  <TourReturn />
  <Transition name="notice">
    <div v-if="notice.current.value !== null" class="notice" role="status">
      {{ notice.current.value }}
    </div>
  </Transition>
</template>
