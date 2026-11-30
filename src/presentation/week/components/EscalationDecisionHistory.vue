<script setup lang="ts">
import { computed } from "vue";
import type { EscalationDecision } from "../../../application/outbox";
import { OpenNoteButton } from "../../notes";
import { useMessages } from "../../shell";

const props = defineProps<{ decisions: readonly EscalationDecision[] }>();
const texts = useMessages().week.escalation;
const t = texts.approvals;
const labels = {
  weekly_approval: t.weeklyEntry,
  acute_approval: t.acuteEntry,
  pause: t.pauseEntry,
};
const rows = computed(() =>
  props.decisions.map((decision) => {
    const { title, action, stage, week_of, resume_on, recorded_at, reason } = decision.values;
    const description = [
      action === undefined ? undefined : labels[action],
      stage === undefined ? undefined : texts.stages[stage],
      week_of === undefined ? undefined : t.week(week_of),
      resume_on === undefined ? undefined : t.pausedUntil(resume_on),
      recorded_at?.slice(0, 10),
    ]
      .filter(Boolean)
      .join(" · ");
    return { path: decision.path, title: title ?? decision.fileName, description, reason };
  }),
);
</script>

<template>
  <details v-if="rows.length > 0" class="wm:flex wm:flex-col wm:gap-2 wm:text-sm">
    <summary class="wm:cursor-pointer wm:font-medium">{{ t.history }}</summary>
    <ul class="wm:mt-2 wm:flex wm:flex-col wm:gap-2">
      <li v-for="row in rows" :key="row.path" class="wm:flex wm:flex-col wm:gap-1">
        <p>{{ row.description }}</p>
        <p v-if="row.reason" class="wm:whitespace-pre-wrap wm:wrap-anywhere">{{ row.reason }}</p>
        <OpenNoteButton :path="row.path" :name="row.title" />
      </li>
    </ul>
  </details>
</template>
