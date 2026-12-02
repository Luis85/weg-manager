<script setup lang="ts">
import { computed, useTemplateRef } from "vue";
import {
  createProductFeedback,
  updateProductFeedback,
  type ProductFeedback,
} from "../../../application/feedback";
import { describeRecordIssue } from "../../../application/notes";
import { feedbackFormFields, feedbackValues, productFeedbackType } from "../../../domain/feedback";
import { RecordForm, TextField, useRecordForm } from "../../notes";
import { useMessages } from "../../shell";
import FeedbackTextArea from "./FeedbackTextArea.vue";

const props = defineProps<{ record: ProductFeedback | undefined }>();
const emit = defineEmits<{ saved: [id: string]; cancel: [] }>();
const root = useTemplateRef<{ $el: HTMLElement }>("root");
const messages = useMessages();
const t = messages.feedback;
const {
  form,
  validators,
  errorOf,
  conflicts,
  pending,
  blocked,
  label,
  show,
  summary,
  notice,
  submit,
  resolve,
} = useRecordForm({
  type: productFeedbackType,
  record: props.record,
  create: createProductFeedback,
  update: updateProductFeedback,
  invalid: "InvalidProductFeedbackError",
  rules: (input) => productFeedbackType.check(feedbackValues(input)),
  describe: (issue) => describeRecordIssue(issue, messages.notes, t),
  labels: t.fields,
  summary: t.errors.record,
  root: () => root.value?.$el,
  done: (id) => emit("saved", id),
});

const narrativeFields = new Set(["observation", "expectation", "impact"]);
const fields = computed(() => ({
  cancel: t.cancel,
  save: t.save,
  summary: summary.value,
  notice: notice.value,
  conflicts: conflicts.value,
  pending: pending.value,
  blocked: blocked.value,
  label,
  show,
}));
</script>

<template>
  <RecordForm
    ref="root"
    form-id="feedback-form"
    save-id="feedback-save"
    v-bind="fields"
    @submit="submit"
    @apply="resolve"
    @cancel="emit('cancel')"
  >
    <form.Field
      v-for="name in feedbackFormFields"
      :key="name"
      :name="name"
      :validators="validators(name)"
    >
      <template #default="{ field }">
        <FeedbackTextArea
          v-if="narrativeFields.has(name)"
          :label="t.fields[name]"
          :value="field.state.value"
          :error="errorOf(name, field.state.meta)"
          :test-id="`feedback-${name}`"
          @change="field.handleChange"
          @blur="field.handleBlur"
        />
        <TextField
          v-else
          :label="t.fields[name]"
          :value="field.state.value"
          :error="errorOf(name, field.state.meta)"
          :test-id="`feedback-${name}`"
          :help="name === 'external_ref' ? t.linkHelp : undefined"
          :required="name === 'flow'"
          :autofocus="name === 'flow'"
          @change="field.handleChange"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
  </RecordForm>
</template>
