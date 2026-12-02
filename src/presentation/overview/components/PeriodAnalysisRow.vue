<script setup lang="ts">
import type { AnalysisRow } from "../../../application/overview";
import { useMessages } from "../../shell";
import PeriodAnalysisEvent from "./PeriodAnalysisEvent.vue";

defineProps<{ row: AnalysisRow }>();
const t = useMessages().overview.analysis;
</script>

<template>
  <li
    data-testid="period-analysis-row"
    :data-analysis-key="`${row.matterId}-${row.metric}`"
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-2 wm:rounded-md wm:border wm:border-default wm:p-3"
  >
    <h5 class="wm:text-sm wm:font-semibold wm:wrap-break-word">{{ row.matterLabel }}</h5>
    <p class="wm:text-sm">
      {{ t.states[row.state] }}
      <span v-if="row.days !== undefined"> · {{ t.days(row.days) }}</span>
    </p>
    <dl class="wm:m-0 wm:grid wm:gap-3 wm:text-sm wm:sm:grid-cols-2">
      <PeriodAnalysisEvent :label="t.start" :event="row.start" />
      <PeriodAnalysisEvent :label="t.end" :event="row.end" />
    </dl>
  </li>
</template>
