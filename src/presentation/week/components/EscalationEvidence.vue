<script setup lang="ts">
import { computed } from "vue";
import type { EscalationCase } from "../../../application/outbox";
import { OpenNoteButton } from "../../notes";
import { useMessages } from "../../shell";

const props = defineProps<{ entry: EscalationCase }>();
const catalog = useMessages();
const t = catalog.week.escalation;

const due = computed(() => {
  const { due_on, due_kind, due_checked, due_source } = props.entry.matter.values;
  if (due_on === undefined) return t.noDue;
  return [
    due_on,
    due_kind === undefined ? t.unknownMeaning : catalog.matters.dueKinds[due_kind],
    due_source,
    due_checked === undefined ? t.unknownCheck : catalog.matters.dueChecks[due_checked],
  ]
    .filter((part) => part !== undefined)
    .join(" · ");
});
const facts = computed(() => {
  const assignment = props.entry.assignment?.values;
  const stage = assignment?.stage;
  return [
    { label: t.promiseOn, text: props.entry.matter.values.promised_on ?? t.unknownDate },
    { label: t.currentDue, text: due.value },
    {
      label: t.assignedStage,
      text:
        stage === undefined
          ? t.noAssignment
          : stage === "not_escalation"
            ? t.notEscalation
            : t.stages[stage],
    },
    { label: t.communicatedDue, text: assignment?.response_due_on ?? t.noDue },
  ];
});
</script>

<template>
  <section class="wm:flex wm:flex-col wm:gap-2" :aria-label="t.evidence">
    <h5 class="wm:text-sm wm:font-semibold">{{ t.evidence }}</h5>
    <dl class="wm:grid wm:grid-cols-[auto_1fr] wm:gap-x-3 wm:gap-y-1 wm:text-sm">
      <template v-for="fact in facts" :key="fact.label">
        <dt class="wm:font-medium">{{ fact.label }}</dt>
        <dd class="wm:wrap-anywhere">{{ fact.text }}</dd>
      </template>
    </dl>
    <div v-if="entry.gaps.length > 0" class="wm:flex wm:flex-col wm:gap-1">
      <h6 class="wm:text-sm wm:font-medium">{{ t.gaps }}</h6>
      <ul class="wm:flex wm:flex-col wm:gap-1 wm:text-sm wm:text-warning">
        <li v-for="gap in entry.gaps" :key="gap" data-testid="escalation-gap">
          {{ t.gapsText[gap] }}
        </li>
      </ul>
    </div>
    <div class="wm:flex wm:flex-col wm:gap-1">
      <h6 class="wm:text-sm wm:font-medium">{{ t.sources }}</h6>
      <ul v-if="entry.sources.length > 0" class="wm:flex wm:flex-col wm:gap-2">
        <li
          v-for="source in entry.sources"
          :key="source.path"
          class="wm:flex wm:flex-wrap wm:items-center wm:gap-2 wm:text-sm"
          data-testid="escalation-source"
        >
          <span
            >{{ source.values.received_on ?? t.unknownDate }} ·
            {{ source.values.subject ?? source.fileName }}</span
          >
          <OpenNoteButton :path="source.path" :name="source.values.subject ?? source.fileName" />
        </li>
      </ul>
      <p v-else class="wm:text-sm wm:text-muted">{{ t.noSources }}</p>
    </div>
  </section>
</template>
