<script setup lang="ts">
import { computed } from "vue";
import type { DecisionCard } from "../../../application/week";
import { useMessages } from "../../shell";
import { decisionChoiceLabel } from "../decision-options";

const props = defineProps<{ card: DecisionCard }>();
const catalog = useMessages();
const t = catalog.week.decisionAction;
const fields = catalog.week.decisionCard.record.fields;
const choice = computed(() =>
  decisionChoiceLabel(props.card.values, props.card.values.choice ?? ""),
);
const statusLine = computed(() => {
  const { status, decided_at, review_on } = props.card.values;
  return [
    status === undefined || status === "open" ? "" : t.states[status],
    status === "deferred" && review_on !== undefined ? t.deferredUntil(review_on) : "",
    decided_at === undefined ? "" : t.confirmedAt(decided_at),
  ]
    .filter(Boolean)
    .join(" · ");
});
</script>

<template>
  <p v-if="statusLine" class="wm:text-sm wm:text-muted">{{ statusLine }}</p>
  <p v-if="choice" class="wm:text-sm">{{ fields.choice }} · {{ choice }}</p>
  <p v-if="card.values.note" class="wm:text-sm wm:whitespace-pre-wrap">
    {{ card.values.note }}
  </p>
</template>
