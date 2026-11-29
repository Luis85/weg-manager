<script setup lang="ts">
import { computed } from "vue";
import type {
  escalationDecisionState,
  EscalationCase,
  EscalationDecision,
} from "../../../application/outbox";
import type { CalendarDay } from "../../../domain/shell";
import { addDays } from "../../../domain/week";
import { useMessages } from "../../shell";
import EscalationDecisionHistory from "./EscalationDecisionHistory.vue";

const props = defineProps<{
  state: ReturnType<typeof escalationDecisionState>;
  decisions: readonly EscalationDecision[];
  entry: EscalationCase;
  today: CalendarDay;
  acuteDays: number;
  pending: boolean;
}>();
const texts = useMessages().week.escalation;
const t = texts.approvals;
const cutoff = computed(() => addDays(props.today, props.acuteDays));
const critical = computed(() =>
  [
    { label: texts.currentDue, date: props.entry.matter.values.due_on },
    { label: texts.communicatedDue, date: props.entry.assignment?.values.response_due_on },
  ].filter(({ date }) => date !== undefined && date <= cutoff.value),
);
const pausedOn = computed(() => props.state.resumeOn ?? texts.unknownDate);
const current = computed(() => props.state.decision?.values);
const approvedText = computed(() => {
  const stage = current.value?.stage;
  const week = current.value?.week_of;
  return [
    t.approved,
    stage === undefined ? undefined : texts.stages[stage],
    week === undefined ? undefined : t.week(week),
  ]
    .filter(Boolean)
    .join(" · ");
});
const statusText = computed(() => {
  if (props.pending) return t.loadingBasis;
  if (props.state.kind === "approved") return approvedText.value;
  if (props.state.kind === "review-required") {
    return current.value?.action === "pause" ? t.resumeReview : t.stale;
  }
  return undefined;
});
const statusId = computed(() => {
  if (props.pending) return undefined;
  if (props.state.kind === "approved") return "escalation-approval";
  return props.state.decision?.values.action === "pause"
    ? "escalation-resumed"
    : "escalation-approval-stale";
});
</script>

<template>
  <div
    v-if="state.kind === 'paused'"
    class="wm:flex wm:flex-col wm:gap-2"
    data-testid="escalation-paused"
  >
    <p class="wm:text-sm wm:font-semibold">{{ t.pausedUntil(pausedOn) }}</p>
    <p class="wm:text-sm wm:whitespace-pre-wrap">{{ state.decision?.values.reason }}</p>
    <section
      v-if="critical.length > 0"
      class="wm:flex wm:flex-col wm:gap-1 wm:text-warning"
      data-testid="escalation-critical"
    >
      <p class="wm:text-sm wm:font-semibold">{{ t.critical }}</p>
      <ul class="wm:text-sm">
        <li v-for="date in critical" :key="date.label">{{ date.label }} · {{ date.date }}</li>
      </ul>
    </section>
  </div>
  <p v-else-if="statusText" role="status" class="wm:text-sm wm:font-medium" :data-testid="statusId">
    {{ statusText }}
  </p>
  <EscalationDecisionHistory :decisions="decisions" />
</template>
