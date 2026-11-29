<script setup lang="ts">
import { computed } from "vue";
import type { assessEscalation } from "../../../domain/outbox";
import { useMessages } from "../../shell";

const props = defineProps<{ result: ReturnType<typeof assessEscalation> }>();
const t = useMessages().week.escalation;
const text = computed(() => {
  const result = props.result;
  switch (result.kind) {
    case "wait":
      return t.wait[result.anchor](result.until);
    case "clarify":
      return t.clarification[result.reason];
    case "suggest":
      return t.stages[result.stage];
    case "review":
    default:
      return t.reviewNeeded;
  }
});
</script>

<template>
  <div
    v-if="result.kind === 'suggest'"
    class="wm:flex wm:flex-col wm:gap-1"
    data-testid="escalation-proposal"
  >
    <p class="wm:text-sm">
      <span class="wm:font-semibold">{{ t.proposal }}</span> · {{ text }}
    </p>
    <p v-if="result.suggestedResponseDueOn" class="wm:text-sm wm:text-muted">
      {{ t.proposedDate(result.suggestedResponseDueOn) }}
    </p>
  </div>
  <p v-else class="wm:text-sm" data-testid="escalation-assessment">{{ text }}</p>
</template>
