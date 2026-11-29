<script setup lang="ts">
import { onScopeDispose, shallowRef, useTemplateRef, watch } from "vue";
import type { Matter, Source } from "../../../application/matters";
import type { UserMessage } from "../../../application/shell";
import type { DecisionCard } from "../../../application/week";
import type { CalendarDay } from "../../../domain/shell";
import { OpenNoteButton, RecordSheet, type RecordSheetState } from "../../notes";
import { ErrorNotice, useMessages } from "../../shell";
import type { StagedDecision } from "../use-decision-batch";
import type { FollowUpApproval, QueuedFollowUp } from "../use-follow-up-batch";
import DecisionActionPanel from "./DecisionActionPanel.vue";
import DecisionCardForm from "./DecisionCardForm.vue";
import DecisionFollowUpPanel from "./DecisionFollowUpPanel.vue";

const props = defineProps<{
  state: RecordSheetState;
  matter: Matter | undefined;
  card: DecisionCard | undefined;
  sources: readonly Source[];
  today: CalendarDay;
  defaultReviewOn: CalendarDay;
  staged: StagedDecision | undefined;
  followUpEntry: QueuedFollowUp | undefined;
  draftVersion: number;
  draftError: UserMessage | undefined;
}>();
const emit = defineEmits<{
  done: [];
  cancel: [];
  stage: [entry: { choice: string; note: string }];
  changed: [status: "open" | "deferred" | "withdrawn"];
  stageFollowUp: [entry: FollowUpApproval];
  actionDirty: [value: boolean];
}>();
const t = useMessages().week.decisionCard;
const draftDirty = shallowRef(false);
const decisionDirty = shallowRef(false);
const followUpDirty = shallowRef(false);
watch(
  () => decisionDirty.value || followUpDirty.value,
  (value) => emit("actionDirty", value),
  { immediate: true },
);
onScopeDispose(() => emit("actionDirty", false));
const body = useTemplateRef<HTMLElement>("body");
watch(
  () => props.draftVersion,
  () => body.value?.querySelector<HTMLElement>("[data-testid=decision-choice]")?.focus(),
  { flush: "post" },
);
</script>

<template>
  <RecordSheet :title="t.title" :state="state">
    <template #body>
      <div v-if="card && !card.editable" class="wm:flex wm:flex-col wm:gap-3 wm:p-4">
        <p tabindex="-1" data-autofocus>{{ t.readOnly }}</p>
        <OpenNoteButton :path="card.path" :name="card.values.title ?? card.fileName" />
      </div>
      <div v-else-if="matter" ref="body">
        <ErrorNotice v-if="draftError" :message="draftError" />
        <DecisionCardForm
          :key="draftVersion"
          :matter="matter"
          :card="card"
          :sources="sources"
          @done="emit('done')"
          @cancel="emit('cancel')"
          @dirty="draftDirty = $event"
        />
        <DecisionActionPanel
          v-if="card"
          :card="card"
          :today="today"
          :default-review-on="defaultReviewOn"
          :staged="staged"
          :draft-dirty="draftDirty"
          @stage="emit('stage', $event)"
          @changed="emit('changed', $event)"
          @dirty="decisionDirty = $event"
        />
        <DecisionFollowUpPanel
          v-if="card"
          :card="card"
          :entry="followUpEntry"
          :blocked="draftDirty || decisionDirty"
          @stage="emit('stageFollowUp', $event)"
          @dirty="followUpDirty = $event"
          @withdrawn="emit('changed', 'withdrawn')"
        />
      </div>
    </template>
  </RecordSheet>
</template>
