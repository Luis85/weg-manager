<script setup lang="ts">
import type { Matter, Source } from "../../../application/matters";
import type { DecisionCard } from "../../../application/week";
import { OpenNoteButton, RecordSheet, type RecordSheetState } from "../../notes";
import { useMessages } from "../../shell";
import DecisionCardForm from "./DecisionCardForm.vue";

defineProps<{
  state: RecordSheetState;
  matter: Matter | undefined;
  card: DecisionCard | undefined;
  sources: readonly Source[];
}>();
const emit = defineEmits<{ done: []; cancel: [] }>();
const t = useMessages().week.decisionCard;
</script>

<template>
  <RecordSheet :title="t.title" :state="state">
    <template #body>
      <div v-if="card && !card.editable" class="wm:flex wm:flex-col wm:gap-3 wm:p-4">
        <p tabindex="-1" data-autofocus>{{ t.readOnly }}</p>
        <OpenNoteButton :path="card.path" :name="card.values.title ?? card.fileName" />
      </div>
      <DecisionCardForm
        v-else-if="matter"
        :matter="matter"
        :card="card"
        :sources="sources"
        @done="emit('done')"
        @cancel="emit('cancel')"
      />
    </template>
  </RecordSheet>
</template>
