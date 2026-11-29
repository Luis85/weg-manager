<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, shallowRef, useTemplateRef, watch } from "vue";
import { todoList, todoListChanges } from "../../../application/matters";
import {
  decisionFollowUpPreview,
  messageDraftList,
  messageDraftListChanges,
  type DecisionCard,
} from "../../../application/week";
import { followUpState } from "../../../domain/week";
import { useMessages, useStream } from "../../shell";
import type { FollowUpArtifact } from "../follow-up-artifacts";
import { useDecisionRecipients } from "../use-decision-recipients";
import type { FollowUpApproval, QueuedFollowUp } from "../use-follow-up-batch";
import DecisionFollowUpForm from "./DecisionFollowUpForm.vue";
import DecisionWithdrawal from "./DecisionWithdrawal.vue";
import FollowUpArtifactList from "./FollowUpArtifactList.vue";

const props = defineProps<{
  card: DecisionCard;
  entry: QueuedFollowUp | undefined;
  blocked: boolean;
}>();
const emit = defineEmits<{
  stage: [entry: FollowUpApproval];
  dirty: [value: boolean];
  withdrawn: [];
}>();
const t = useMessages().week.followUp;
const todos = useStream(todoList, todoListChanges);
const messages = useStream(messageDraftList, messageDraftListChanges);
const recipients = useDecisionRecipients(() => props.card.values.community_id);
const editing = shallowRef(false);
const heading = useTemplateRef<HTMLElement>("heading");
watch(editing, () => heading.value?.focus(), { flush: "post" });
const preview = computed(() => decisionFollowUpPreview(props.card));
const canWithdraw = computed(() => {
  const { status, choice, decided_at } = props.card.values;
  return status !== "withdrawn" && choice !== undefined && decided_at !== undefined;
});
const start = () => {
  if (!props.blocked) editing.value = true;
};

type FollowUpRecord = {
  readonly path: string;
  readonly fileName: string;
  readonly values: Parameters<typeof followUpState>[0] & {
    readonly title?: string | undefined;
    readonly recipient_ids?: readonly string[] | undefined;
  };
};
const nameOf = (record: FollowUpRecord, kind: FollowUpArtifact["kind"]) => {
  if (kind === "todo") return record.values.title ?? record.fileName;
  const targetId = record.values.recipient_ids?.[0];
  return recipients.value.find(({ value }) => value === targetId)?.label;
};
const artifacts = (records: readonly FollowUpRecord[], kind: FollowUpArtifact["kind"]) =>
  records.flatMap((record): FollowUpArtifact[] => {
    if (props.card.id === undefined || record.values.decision_card_id !== props.card.id) return [];
    if (record.values["community_id"] !== props.card.values.community_id) return [];
    const state = followUpState(record.values, props.card.values);
    if (state === undefined) return [];
    const title = nameOf(record, kind);
    return [{ path: record.path, ...(title === undefined ? {} : { title }), kind, state }];
  });
const existing = computed(() => [
  ...artifacts(todos.value.records, "todo"),
  ...artifacts(messages.value.records, "message"),
]);
</script>

<template>
  <section class="wm:flex wm:flex-col wm:items-start wm:gap-3 wm:px-4 wm:pb-4 wm:sm:px-6">
    <section v-if="existing.length > 0" data-testid="decision-follow-up-existing">
      <h3 class="wm:mb-2 wm:text-sm wm:font-semibold">{{ t.existing }}</h3>
      <FollowUpArtifactList :items="existing" />
    </section>
    <template v-if="preview">
      <div v-if="editing" class="wm:flex wm:w-full wm:flex-col wm:gap-2">
        <h3 ref="heading" tabindex="-1" class="wm:text-sm wm:font-semibold">{{ t.preview }}</h3>
        <DecisionFollowUpForm
          :card="card"
          :preview="preview"
          :entry="entry"
          :choices="recipients"
          :blocked="blocked"
          @stage="emit('stage', $event)"
          @dirty="emit('dirty', $event)"
        />
      </div>
      <UButton
        v-else
        type="button"
        color="neutral"
        variant="outline"
        :label="t.action"
        :aria-disabled="blocked ? 'true' : undefined"
        data-testid="decision-follow-up"
        @click="start"
      />
    </template>
    <DecisionWithdrawal
      v-if="canWithdraw"
      :card="card"
      :blocked="blocked"
      @withdrawn="emit('withdrawn')"
    />
  </section>
</template>
