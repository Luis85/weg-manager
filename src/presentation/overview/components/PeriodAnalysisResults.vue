<script setup lang="ts">
import { computed } from "vue";
import type {
  AnalysisCandidates,
  AnalysisChoice,
  AnalysisRow,
} from "../../../application/overview";
import { useMessages } from "../../shell";
import PeriodAnalysisPair from "./PeriodAnalysisPair.vue";
import PeriodAnalysisRow from "./PeriodAnalysisRow.vue";

const props = defineProps<{
  rows: readonly AnalysisRow[];
  candidates: readonly AnalysisCandidates[];
  gaps: number;
  pending: boolean;
}>();
const emit = defineEmits<{ apply: [choice: AnalysisChoice] }>();
const t = useMessages().overview.analysis;
const metricKeys = Object.keys(t.ranges) as AnalysisRow["metric"][];
const states = ["complete", "open", "unknown"] as const;
const splitByState = (rows: readonly AnalysisRow[]) =>
  states
    .map((state) => ({ state, rows: rows.filter((row) => row.state === state) }))
    .filter((group) => group.rows.length > 0);
const groups = computed(() =>
  metricKeys
    .map((metric) => ({
      metric,
      sections: splitByState(props.rows.filter((row) => row.metric === metric)),
      candidates: props.candidates.filter((candidate) => candidate.metric === metric),
      help: metric === "leadTime" ? t.leadTimeHelp : t.pairingHelp,
    }))
    .filter(({ sections, candidates }) => sections.length + candidates.length > 0),
);
const rowKey = (row: AnalysisRow) =>
  [row.matterId, row.state, row.start?.id ?? "", row.end?.id ?? ""].join("/");
</script>

<template>
  <div class="wm:flex wm:min-w-0 wm:flex-col wm:gap-4">
    <p
      v-if="gaps > 0"
      role="status"
      class="wm:text-sm wm:text-muted"
      data-testid="period-analysis-gaps"
    >
      {{ t.gaps(gaps) }}
    </p>
    <p v-if="groups.length === 0" class="wm:text-sm wm:text-muted">{{ t.empty }}</p>
    <section
      v-for="group in groups"
      :key="group.metric"
      class="wm:flex wm:min-w-0 wm:flex-col wm:gap-3"
    >
      <h3 class="wm:text-base wm:font-semibold">{{ t.ranges[group.metric] }}</h3>
      <section
        v-for="section in group.sections"
        :key="section.state"
        :data-analysis-state="section.state"
        class="wm:flex wm:min-w-0 wm:flex-col wm:gap-2"
      >
        <h4 class="wm:text-sm wm:font-semibold">
          {{ t.groups[section.state](section.rows.length) }}
        </h4>
        <ul class="wm:m-0 wm:flex wm:list-none wm:flex-col wm:gap-2 wm:p-0">
          <PeriodAnalysisRow v-for="row in section.rows" :key="rowKey(row)" :row="row" />
        </ul>
      </section>
      <section v-if="group.candidates.length" class="wm:flex wm:min-w-0 wm:flex-col wm:gap-2">
        <h4 class="wm:text-sm wm:font-semibold">{{ t.pairing }}</h4>
        <p class="wm:text-sm wm:text-muted">{{ group.help }}</p>
        <PeriodAnalysisPair
          v-for="candidate in group.candidates"
          :key="candidate.matterId"
          :candidates="candidate"
          :pending="pending"
          @apply="emit('apply', $event)"
        />
      </section>
    </section>
  </div>
</template>
