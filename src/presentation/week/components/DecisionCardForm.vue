<script setup lang="ts">
import { computed, onScopeDispose, useTemplateRef, watch } from "vue";
import type { Matter, Source } from "../../../application/matters";
import {
  createDecisionCard,
  decisionCardInitial,
  describeDecisionCardIssue,
  updateDecisionCard,
  type DecisionCard,
} from "../../../application/week";
import {
  DECISION_OPTION_SLOTS,
  decisionOptionFields,
  decisionCardType,
  validateDecisionCard,
} from "../../../domain/week";
import { OpenNoteButton, RecordForm, TextField, useRecordForm } from "../../notes";
import { useMessages } from "../../shell";
import { decisionSources, unassignedSourceCount } from "../decision-sources";
import DecisionSourceField from "./DecisionSourceField.vue";
import DecisionStringField from "./DecisionStringField.vue";

const props = defineProps<{
  matter: Matter;
  card: DecisionCard | undefined;
  sources: readonly Source[];
}>();
const emit = defineEmits<{ done: []; cancel: []; dirty: [value: boolean] }>();

const catalog = useMessages();
const t = catalog.week.decisionCard;
const fields = t.record.fields;
const action = catalog.week.decisionAction;
const root = useTemplateRef<{ $el: HTMLElement }>("root");
const state = useRecordForm({
  type: decisionCardType,
  record: props.card,
  initial: props.card === undefined ? decisionCardInitial(props.matter) : {},
  create: createDecisionCard,
  update: updateDecisionCard,
  invalid: "InvalidDecisionCardError",
  rules: validateDecisionCard,
  describe: (issue) => describeDecisionCardIssue(issue, t.record, catalog.notes),
  labels: fields,
  summary: catalog.week.errors.decisionInvalid,
  root: () => root.value?.$el,
  done: () => emit("done"),
});
const {
  form,
  conflicts,
  validators,
  errorOf,
  submit,
  resolve,
  label,
  show,
  pending,
  blocked,
  summary,
  notice,
} = state;
watch(state.dirty, (dirty) => emit("dirty", dirty), { immediate: true });
onScopeDispose(() => emit("dirty", false));
const locked = new Set<string>(decisionOptionFields(props.card?.values.choice));

const scope = computed(() => ({
  community: props.card?.values.community_id ?? props.matter.values.community_id,
  matters:
    props.card?.values.matter_ids ?? (props.matter.id === undefined ? [] : [props.matter.id]),
}));
const sourceChoices = computed(() => decisionSources(scope.value, props.sources));
const unchecked = computed(() => unassignedSourceCount(scope.value.community, props.sources));
const current = form.useSelector((formState) => formState.values);
const blank = { value: "", label: t.none };

const slots = DECISION_OPTION_SLOTS.map((slot, index) => {
  const slotFields = [slot.label, slot.detail, slot.consequences];
  return {
    ...slot,
    number: index + 1,
    fields: slotFields,
    open: index === 0 || slotFields.some((key) => current.value[key].trim() !== ""),
  };
});
const complete = (slot: (typeof slots)[number]): boolean =>
  current.value[slot.label].trim() !== "" && current.value[slot.consequences].trim() !== "";
const hasOption = computed(() => slots.some(complete));

const recommendationChoices = computed(() => {
  const selected = current.value.recommendation;
  const choices = slots.map((slot) => ({
    value: slot.id,
    label: current.value[slot.label].trim() || t.option(slot.number),
    available: complete(slot),
  }));
  return [blank, ...choices.filter((option) => option.available || option.value === selected)];
});
const selectedResolution = computed(() =>
  sourceChoices.value.find((source) => source.value === current.value.resolution_source_id),
);
const resolutionChoices = computed(() => {
  const selected = current.value.resolution_source_id;
  const choices = [blank, ...sourceChoices.value];
  if (selected !== "" && selectedResolution.value === undefined) {
    choices.push({ value: selected, label: `${t.missingSource} (${selected})` });
  }
  return choices;
});
const contextFields = ["context", "uncertainty"] as const;
const statementFields = ["draft", "resolution_draft"] as const;
</script>

<template>
  <RecordForm
    ref="root"
    form-id="decision-card-form"
    save-id="decision-card-save"
    :cancel="t.cancel"
    :save="t.save"
    :summary="summary"
    :notice="notice"
    :conflicts="conflicts"
    :pending="pending"
    :blocked="blocked"
    :label="label"
    :show="show"
    @submit="submit"
    @apply="resolve"
    @cancel="emit('cancel')"
  >
    <form.Field name="title" :validators="validators('title')">
      <template #default="{ field }">
        <TextField
          :label="fields.title"
          :value="field.state.value"
          :error="errorOf('title', field.state.meta)"
          test-id="decision-card-title"
          autofocus
          required
          @change="field.handleChange"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
    <DecisionStringField v-for="key in contextFields" :key="key" :name="key" :state="state" />
    <DecisionSourceField name="context_source_ids" :state="state" :choices="sourceChoices" />
    <p v-if="unchecked > 0" class="wm:text-sm wm:text-muted" data-testid="decision-card-unchecked">
      {{ t.unchecked(unchecked) }}
    </p>
    <section class="wm:flex wm:flex-col wm:gap-2" :aria-label="t.options">
      <h3 class="wm:text-base wm:font-semibold">{{ t.options }}</h3>
      <p
        v-if="!hasOption"
        class="wm:text-sm wm:text-warning"
        role="status"
        data-testid="decision-card-options-incomplete"
      >
        {{ t.optionsIncomplete }}
      </p>
      <details
        v-for="slot in slots"
        :key="slot.id"
        :open="slot.open"
        class="wm:rounded-md wm:border wm:border-default wm:p-2"
      >
        <summary class="wm:cursor-pointer wm:text-sm wm:font-medium wm:wrap-anywhere">
          {{ current[slot.label] || t.option(slot.number) }}
        </summary>
        <div class="wm:mt-2 wm:flex wm:flex-col wm:gap-3">
          <DecisionStringField
            v-for="key in slot.fields"
            :key="key"
            :name="key"
            :state="state"
            :locked="locked.has(key)"
          />
        </div>
      </details>
    </section>
    <DecisionStringField name="recommendation" :state="state" :choices="recommendationChoices" />
    <DecisionSourceField name="recommendation_source_ids" :state="state" :choices="sourceChoices" />
    <DecisionStringField v-for="key in statementFields" :key="key" :name="key" :state="state" />
    <DecisionStringField name="resolution_source_id" :state="state" :choices="resolutionChoices" />
    <OpenNoteButton
      v-if="selectedResolution"
      :path="selectedResolution.path"
      :name="selectedResolution.label"
    />
    <p v-if="card === undefined" class="wm:text-sm wm:text-muted">{{ action.saveDraft }}</p>
  </RecordForm>
</template>
