<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useForm } from "@tanstack/vue-form";
import { shallowRef } from "vue";
import { appendReassessment, type ProductFeedback } from "../../../application/feedback";
import { isValidReassessment } from "../../../domain/feedback";
import { TextField } from "../../notes";
import { ErrorNotice, useCommand, useMessages } from "../../shell";
import FeedbackTextArea from "./FeedbackTextArea.vue";

const props = defineProps<{ record: ProductFeedback }>();
const t = useMessages().feedback;
const command = useCommand(appendReassessment);
const saved = shallowRef(false);
const form = useForm({
  defaultValues: { version: "", text: "" },
  validators: {
    onSubmit: ({ value }) =>
      isValidReassessment(value) ? undefined : t.errors.reassessment.field.detail,
  },
  onSubmit: async ({ value: { version, text } }) => {
    const outcome = await command.run(props.record, { version, text });
    if (outcome._tag !== "success") return;
    const current = form.state.values;
    if (current.version === version && current.text === text) form.reset();
    saved.value = true;
  },
});
const errors = form.useSelector((state) => state.errorMap.onSubmit);
const submit = () => {
  if (command.pending.value) return;
  saved.value = false;
  void form.handleSubmit();
};
</script>

<template>
  <form class="wm:flex wm:flex-col wm:gap-2" novalidate @submit.prevent="submit">
    <h4 class="wm:text-sm wm:font-semibold">{{ t.reassessment.title }}</h4>
    <p v-if="errors" class="wm:text-sm wm:text-error" role="alert">{{ errors }}</p>
    <form.Field name="version">
      <template #default="{ field }">
        <TextField
          :label="t.reassessment.version"
          :value="field.state.value"
          :error="false"
          test-id="feedback-reassessment-version"
          required
          @change="field.handleChange"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
    <form.Field name="text">
      <template #default="{ field }">
        <FeedbackTextArea
          :label="t.reassessment.text"
          :value="field.state.value"
          test-id="feedback-reassessment-text"
          @change="field.handleChange"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
    <ErrorNotice v-if="command.message.value" :message="command.message.value" />
    <UButton
      type="submit"
      color="neutral"
      variant="outline"
      class="wm:self-start"
      :label="t.reassessment.save"
      :aria-disabled="command.pending.value ? 'true' : undefined"
      data-testid="feedback-reassessment-save"
    />
    <p v-if="saved" class="wm:text-sm" role="status">{{ t.reassessment.saved }}</p>
  </form>
</template>
