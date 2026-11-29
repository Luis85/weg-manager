<script setup lang="ts">
import { computed } from "vue";
import type { EscalationCase } from "../../../application/outbox";
import { assessEscalation } from "../../../domain/outbox";
import { OpenNoteButton } from "../../notes";
import { useMessages } from "../../shell";
import EscalationAssessment from "./EscalationAssessment.vue";
import EscalationEvidence from "./EscalationEvidence.vue";
import EscalationReceipts from "./EscalationReceipts.vue";

const props = defineProps<{ entry: EscalationCase; title: string; checked: boolean }>();
const emit = defineEmits<{ checked: [value: boolean] }>();
const t = useMessages().week.escalation;
const result = computed(() => assessEscalation(props.entry.evidence, props.checked));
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
    <label class="wm:flex wm:items-center wm:gap-2 wm:text-sm">
      <input
        type="checkbox"
        :checked="checked"
        data-testid="escalation-check-sources"
        @change="emit('checked', ($event.target as HTMLInputElement).checked)"
      />
      {{ t.review }}
    </label>
    <EscalationAssessment v-if="result.kind !== 'review'" :result="result" />
  </li>
</template>
