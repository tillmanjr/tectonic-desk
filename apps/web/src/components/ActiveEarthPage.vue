<script setup lang="ts">
import SummaryBar from "./SummaryBar.vue";
import CatalogTable from "./CatalogTable.vue";
import CombinedMap from "./CombinedMap.vue";
import DepthChart from "./DepthChart.vue";
import EruptionDecadeChart from "./EruptionDecadeChart.vue";
import FilterBar from "./FilterBar.vue";
import FrequencyMagnitudeChart from "./FrequencyMagnitudeChart.vue";
import MagnitudeTimeChart from "./MagnitudeTimeChart.vue";
import MajorEvents from "./MajorEvents.vue";
import SectionProfile from "./SectionProfile.vue";
import StatsStrip from "./StatsStrip.vue";
import VeiChart from "./VeiChart.vue";
import VolcanoCards from "./VolcanoCards.vue";
import VolcanoFilterBar from "./VolcanoFilterBar.vue";
import VolcanoTable from "./VolcanoTable.vue";
import VolcanoTiles from "./VolcanoTiles.vue";
import { SETTINGS, useInjected, VOLCANOES } from "../lib/keys.js";
import { SUMMARY, useQuakeSummary, useVolcanoSummary } from "../lib/summary-fold.js";

/** Earthquakes and volcanoes together: both summaries, both card rows, both refine bars, one map, both analyses. */
const store = useInjected(VOLCANOES);
const settings = useInjected(SETTINGS);
const fold = useInjected(SUMMARY);
const quakes = useQuakeSummary();
const volcanoes = useVolcanoSummary();
</script>

<template>
  <div v-if="store.error.value !== null" class="banner error" role="alert">
    <span>{{ store.error.value }}</span>
    <button type="button" @click="store.load()">Retry</button>
  </div>
  <SummaryBar
    :line="[...quakes.line.value, ...volcanoes.line.value]"
    :arrivals="[...quakes.arrivals.value, ...volcanoes.arrivals.value]"
  />
  <template v-if="!fold.hidden.value">
    <StatsStrip />
    <VolcanoTiles />
    <MajorEvents :rows="settings.current.value.cardRows.combined" />
    <VolcanoCards :rows="settings.current.value.cardRows.combined" />
  </template>
  <FilterBar />
  <VolcanoFilterBar />
  <CombinedMap />
  <SectionProfile volcanoes />
  <p class="sectionlabel">Earthquakes</p>
  <section class="grid2" data-tour="analysis">
    <CatalogTable />
    <div class="charts">
      <MagnitudeTimeChart />
      <FrequencyMagnitudeChart />
      <DepthChart />
    </div>
  </section>
  <p class="sectionlabel">Volcanoes</p>
  <section class="grid2">
    <VolcanoTable />
    <div class="charts">
      <EruptionDecadeChart />
      <VeiChart />
    </div>
  </section>
</template>
