<script setup lang="ts">
import { computed, watch } from "vue";
import type {
  EscalationCase,
  EscalationDecision,
  ReviewedEscalation,
} from "../../../application/outbox";
import { assessEscalation } from "../../../domain/outbox";
import type { CalendarDay } from "../../../domain/shell";
import { ReactionAction, type ReactionIntent } from "../../matters";
import { OpenNoteButton } from "../../notes";
import { ErrorNotice, useMessages } from "../../shell";
import { useEscalationBasis } from "../use-escalation-basis";
import EscalationAssessment from "./EscalationAssessment.vue";
import EscalationEvidence from "./EscalationEvidence.vue";
import EscalationReceipts from "./EscalationReceipts.vue";
import EscalationDecisionControls from "./EscalationDecisionControls.vue";
import EscalationDecisionStatus from "./EscalationDecisionStatus.vue";

const props = defineProps<{
  entry: EscalationCase;
  title: string;
  checked: boolean;
  decisions: readonly EscalationDecision[];
  revision: number;
  weekOf: CalendarDay;
  acuteDays: number;
  selected: boolean;
  busy: boolean;
}>();
const emit = defineEmits<{
  checked: [value: boolean];
  selection: [value: ReviewedEscalation | undefined];
  reaction: [intent: ReactionIntent];
}>();
const t = useMessages().week.escalation;
const { state, paused, reviewed, pending, message } = useEscalationBasis(props);
const today = computed(() => props.entry.evidence.today);
const result = computed(() =>
  assessEscalation(props.entry.evidence, props.checked && !paused.value),
);
const decided = () => {
  emit("selection", undefined);
  emit("checked", false);
};
watch(paused, (active) => {
  if (active) emit("checked", false);
});
</script>

<template>
  <li
    class="wm:flex wm:flex-col wm:gap-4 wm:rounded-md wm:border wm:border-default wm:p-3"
    data-testid="escalation-case"
  >
    <div class="wm:flex wm:flex-wrap wm:items-start wm:justify-between wm:gap-2">
      <h4 class="wm:text-sm wm:font-semibold wm:wrap-anywhere">{{ title }}</h4>
      <OpenNoteButton :path="entry.matter.path" :name="title" />
    </div>
    <EscalationEvidence :entry="entry" />
    <EscalationReceipts :entry="entry" @assigned="emit('checked', false)" />
    <div><ReactionAction :matter="entry.matter" @open="emit('reaction', $event)" /></div>
    <label v-if="!paused" class="wm:flex wm:items-center wm:gap-2 wm:text-sm">
      <input
        type="checkbox"
        :checked="checked"
        data-testid="escalation-check-sources"
        @change="emit('checked', ($event.target as HTMLInputElement).checked)"
      />
      {{ t.review }}
    </label>
    <EscalationAssessment v-if="result.kind !== 'review'" :result="result" />
    <EscalationDecisionStatus
      :state="state"
      :decisions="decisions"
      :entry="entry"
      :today="today"
      :acute-days="acuteDays"
      :pending="pending"
    />
    <ErrorNotice v-if="message" :message="message" />
    <EscalationDecisionControls
      :entry="entry"
      :reviewed="reviewed"
      :today="today"
      :state="state"
      :selected="selected"
      :busy="busy"
      @selection="emit('selection', $event)"
      @changed="decided"
    />
  </li>
</template>
