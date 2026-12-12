<script setup lang="ts">
import type { MyRegion } from "@tectonic/shared";
import { ref } from "vue";
import { CLOCK, MY_REGIONS, useInjected } from "../lib/keys.js";
import { vHint } from "../lib/hint.js";
import { regionsFileName } from "../lib/my-regions.js";

/** Export and import of the reader's regions, so another device or browser can have them. */
const store = useInjected(MY_REGIONS);
const clock = useInjected(CLOCK);
const result = ref<string | null>(null);
/** Imported regions whose id is here already with different content, waiting for the reader. */
const conflicts = ref<MyRegion[]>([]);
const fileInput = ref<HTMLInputElement | null>(null);
const inputKey = ref(0);

function exportAll(): void {
  const now = clock.now.value;
  const blob = new Blob([store.exportText(now)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = regionsFileName(now);
  a.click();
  URL.revokeObjectURL(url);
}
function chooseFile(): void {
  fileInput.value?.click();
}
const plural = (n: number, one: string): string => `${String(n)} ${one}${n === 1 ? "" : "s"}`;
async function onFile(file: File | undefined): Promise<void> {
  if (file === undefined) return;
  inputKey.value += 1;
  const r = store.importText(await file.text());
  conflicts.value = r.conflicts;
  const parts = [`Added ${plural(r.added, "region")}`];
  if (r.same > 0) parts.push(`${String(r.same)} already here`);
  const n = r.conflicts.length;
  if (n > 0) parts.push(`${String(n)} ${n === 1 ? "differs" : "differ"} from yours`);
  result.value =
    r.added + r.same + r.conflicts.length === 0 ? "Not a regions file" : parts.join(" · ");
}
function settle(theirs: MyRegion, keep: "mine" | "theirs"): void {
  store.resolve(theirs, keep);
  conflicts.value = conflicts.value.filter((c) => c.id !== theirs.id);
}
</script>

<template>
  <div class="regions-io">
    <div v-if="result !== null" class="io-result" role="status">{{ result }}</div>
    <div v-for="c in conflicts" :key="c.id" class="io-conflict">
      <span>{{ store.find(c.id)?.name ?? c.name }} differs in the file</span>
      <button type="button" class="keep-mine" @click="settle(c, 'mine')">Keep mine</button>
      <button type="button" class="take-theirs" @click="settle(c, 'theirs')">
        Take the file's
      </button>
    </div>
    <div class="io-buttons">
      <button
        v-hint="'Download your regions as a JSON file, to import on another device'"
        type="button"
        class="export"
        @click="exportAll"
      >
        Export
      </button>
      <button
        v-hint="'Read a regions file; new ones are added, and you choose for any that differ'"
        type="button"
        class="import"
        @click="chooseFile"
      >
        Import
      </button>
      <input
        ref="fileInput"
        :key="inputKey"
        type="file"
        accept="application/json,.json"
        class="io-file"
        aria-label="Regions file"
        @change="onFile(fileInput?.files?.[0])"
      />
    </div>
  </div>
</template>
