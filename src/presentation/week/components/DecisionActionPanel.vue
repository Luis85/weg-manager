<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import UFormField from "@nuxt/ui/components/FormField.vue";
import UTextarea from "@nuxt/ui/components/Textarea.vue";
import { useForm } from "@tanstack/vue-form";
import { computed, nextTick, onScopeDispose, useTemplateRef, watch } from "vue";
import { deferDecision, reopenDecision, type DecisionCard } from "../../../application/week";
import type { CalendarDay } from "../../../domain/shell";
import { canChooseDecision, validateDecisionChoice, validateReviewOn } from "../../../domain/week";
import { ChoiceField, TextField } from "../../notes";
import { ErrorNotice, useCommand, useMessages } from "../../shell";
import { decisionChoices } from "../decision-options";
import type { StagedDecision } from "../use-decision-batch";
import DecisionActionReadback from "./DecisionActionReadback.vue";

const props = defineProps<{
  card: DecisionCard;
  today: CalendarDay;
  defaultReviewOn: CalendarDay;
  staged: StagedDecision | undefined;
  draftDirty: boolean;
}>();
const emit = defineEmits<{
  stage: [entry: { choice: string; note: string }];
  changed: [status: "open" | "deferred"];
  dirty: [value: boolean];
}>();
const catalog = useMessages();
const t = catalog.week.decisionAction;
const fields = catalog.week.decisionCard.record.fields;
const root = useTemplateRef<HTMLElement>("root");
const focusInvalid = (id: string) => {
  void nextTick(() => root.value?.querySelector<HTMLElement>(`[data-testid=${id}]`)?.focus());
};

const defer = useCommand(deferDecision);
const reopen = useCommand(reopenDecision);
const stageForm = useForm({
  defaultValues: { choice: props.staged?.choice ?? "", note: props.staged?.note ?? "" },
  onSubmit: ({ value }) => emit("stage", value),
  onSubmitInvalid: () => focusInvalid("decision-choice"),
});
const deferForm = useForm({
  defaultValues: { reviewOn: props.defaultReviewOn },
  onSubmit: async ({ value }) => {
    const result = await defer.run(props.card, value.reviewOn);
    if (result._tag === "success") emit("changed", "deferred");
  },
  onSubmitInvalid: () => focusInvalid("decision-review-date"),
});
const stageDirty = stageForm.useSelector((state) => state.isDirty);
const deferDirty = deferForm.useSelector((state) => state.isDirty);
watch(
  () => stageDirty.value || deferDirty.value,
  (dirty) => emit("dirty", dirty),
  { immediate: true },
);
onScopeDispose(() => emit("dirty", false));

const choiceIssue = ({ value }: { value: string }) => {
  const issue = validateDecisionChoice(props.card.values, value);
  return issue === undefined ? undefined : t.choiceIssues[issue];
};
const reviewIssue = ({ value }: { value: string }) => {
  const issue = validateReviewOn(value, props.today);
  return issue === undefined ? undefined : t.reviewIssues[issue];
};
const choices = computed(() => [
  { value: "", label: t.choose },
  ...decisionChoices(props.card.values),
]);

const active = computed(() => canChooseDecision(props.card.values, props.today));
const mayReopen = computed(() => props.card.values.status === "decided");
const blocked = computed(() => props.draftDirty || defer.pending.value || reopen.pending.value);
const message = computed(() => defer.message.value ?? reopen.message.value);
const submitStage = () => {
  if (!blocked.value) void stageForm.handleSubmit();
};
const submitDefer = () => {
  if (!blocked.value) void deferForm.handleSubmit();
};
const reopenCard = async () => {
  if (blocked.value) return;
  const result = await reopen.run(props.card);
  if (result._tag === "success") emit("changed", "open");
};
</script>

<template>
  <section
    ref="root"
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-3 wm:border-t wm:border-default wm:p-4 wm:wrap-anywhere wm:sm:p-6"
    :aria-label="t.title"
    data-testid="decision-action-panel"
  >
    <h3 class="wm:text-base wm:font-semibold">{{ t.title }}</h3>
    <p v-if="draftDirty" class="wm:text-sm wm:text-muted" role="status">{{ t.saveFirst }}</p>
    <DecisionActionReadback :card="card" />
    <template v-if="active">
      <form class="wm:flex wm:flex-col wm:items-start wm:gap-3" @submit.prevent="submitStage">
        <stageForm.Field
          name="choice"
          :validators="{ onChange: choiceIssue, onSubmit: choiceIssue }"
        >
          <template #default="{ field }">
            <ChoiceField
              class="wm:w-full"
              :label="fields.choice"
              :value="field.state.value"
              :options="choices"
              :error="field.state.meta.errors[0] ?? false"
              test-id="decision-choice"
              required
              @change="field.handleChange"
              @blur="field.handleBlur"
            />
          </template>
        </stageForm.Field>
        <stageForm.Field name="note">
          <template #default="{ field }">
            <UFormField class="wm:w-full" :label="fields.note">
              <UTextarea
                :model-value="field.state.value"
                :rows="2"
                class="wm:w-full"
                data-testid="decision-context-note"
                @update:model-value="(next: string) => field.handleChange(next)"
              />
            </UFormField>
          </template>
        </stageForm.Field>
        <UButton
          type="submit"
          :label="t.stage"
          :aria-disabled="blocked ? 'true' : undefined"
          data-testid="decision-stage"
        />
      </form>
      <form class="wm:flex wm:flex-wrap wm:items-end wm:gap-3" @submit.prevent="submitDefer">
        <deferForm.Field
          name="reviewOn"
          :validators="{ onChange: reviewIssue, onSubmit: reviewIssue }"
        >
          <template #default="{ field }">
            <TextField
              :label="fields.review_on"
              :value="field.state.value"
              :error="field.state.meta.errors[0] ?? false"
              type="date"
              test-id="decision-review-date"
              required
              @change="field.handleChange"
              @blur="field.handleBlur"
            />
          </template>
        </deferForm.Field>
        <UButton
          type="submit"
          color="neutral"
          variant="outline"
          :label="t.defer"
          :aria-disabled="blocked ? 'true' : undefined"
          data-testid="decision-defer"
        />
      </form>
    </template>
    <UButton
      v-else-if="mayReopen"
      class="wm:self-start"
      type="button"
      :label="t.reopen"
      :aria-disabled="blocked ? 'true' : undefined"
      data-testid="decision-reopen"
      @click="reopenCard"
    />
    <ErrorNotice v-if="message" :message="message" />
  </section>
</template>
