<script setup lang="ts">
import type { EscalationDecision } from "../../../application/outbox";
import { localDay } from "../../../domain/shell";
import { OpenNoteButton } from "../../notes";
import { useMessages } from "../../shell";

defineProps<{ entries: readonly EscalationDecision[] }>();
const messages = useMessages();
const t = messages.matters.history.escalation;
const stages = messages.week.escalation.stages;

const label = ({ values }: EscalationDecision): string => {
  const action = values.action === undefined ? undefined : t.actions[values.action];
  const stage = values.stage === undefined ? undefined : stages[values.stage];
  const recorded = values.recorded_at;
  const day = recorded === undefined ? undefined : localDay(new Date(recorded), "Europe/Berlin");
  return [day, action, stage].filter(Boolean).join(" · ");
};
</script>

<template>
  <section v-if="entries.length > 0" class="wm:space-y-2" :aria-label="t.heading">
    <h4 class="wm:text-sm wm:font-semibold">{{ t.heading }}</h4>
    <ol class="wm:space-y-2">
      <li v-for="entry in entries" :key="entry.path" data-testid="matter-escalation-decision">
        <div class="wm:flex wm:flex-wrap wm:items-center wm:justify-between wm:gap-2">
          <p class="wm:text-sm wm:font-medium">{{ label(entry) }}</p>
          <OpenNoteButton :path="entry.path" :name="entry.values.title ?? entry.fileName" />
        </div>
        <p v-if="entry.values.reason" class="wm:text-sm wm:whitespace-pre-wrap wm:wrap-anywhere">
          {{ entry.values.reason }}
        </p>
        <p v-if="entry.values.resume_on" class="wm:text-xs wm:text-muted">
          {{ t.resumeOn(entry.values.resume_on) }}
        </p>
      </li>
    </ol>
  </section>
</template>
