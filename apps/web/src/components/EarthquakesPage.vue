<script setup lang="ts">
import SummaryBar from "./SummaryBar.vue";
import CatalogTable from "./CatalogTable.vue";
import DepthChart from "./DepthChart.vue";
import FilterBar from "./FilterBar.vue";
import FrequencyMagnitudeChart from "./FrequencyMagnitudeChart.vue";
import MagnitudeTimeChart from "./MagnitudeTimeChart.vue";
import MajorEvents from "./MajorEvents.vue";
import QuakeMap from "./QuakeMap.vue";
import SectionProfile from "./SectionProfile.vue";
import StatsStrip from "./StatsStrip.vue";
import { SETTINGS, useInjected } from "../lib/keys.js";
import { SUMMARY, useQuakeSummary } from "../lib/summary-fold.js";

const settings = useInjected(SETTINGS);
const fold = useInjected(SUMMARY);
const quakes = useQuakeSummary();
</script>

<template>
  <SummaryBar :line="quakes.line.value" :arrivals="quakes.arrivals.value" />
  <template v-if="!fold.hidden.value">
    <StatsStrip />
    <MajorEvents :rows="settings.current.value.cardRows.alone" />
  </template>
  <FilterBar />
  <QuakeMap />
  <SectionProfile />
  <section class="grid2">
    <CatalogTable />
    <div class="charts">
      <MagnitudeTimeChart />
      <FrequencyMagnitudeChart />
      <DepthChart />
    </div>
  </section>
</template>
