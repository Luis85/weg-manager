<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useForm } from "@tanstack/vue-form";
import { nextTick, useId, useTemplateRef, watch } from "vue";
import type { ChatContextChoice } from "../../application/chat";
import { CHAT_MAX_SELECTION, validChatPrompt } from "../../domain/chat";
import { useMessages } from "../shell";

const props = defineProps<{
  choices: readonly ChatContextChoice[] | undefined;
  pending: boolean;
  full: boolean;
}>();
const emit = defineEmits<{
  review: [draft: { prompt: string; contextIds: string[] }];
  edit: [];
}>();
const t = useMessages().chat;
const id = useId();
const prompt = useTemplateRef<HTMLTextAreaElement>("prompt");
const form = useForm({
  defaultValues: { prompt: "", contextIds: [] as string[] },
  onSubmitInvalid: () => void nextTick(() => prompt.value?.focus()),
  onSubmit: ({ value }) => emit("review", value),
});
const validate = {
  onSubmit: ({ value }: { value: string }) =>
    validChatPrompt(value) ? undefined : t.invalidPrompt,
};
const submit = () => {
  if (!props.pending && !props.full) void form.handleSubmit();
};

const updateContext = (ids: string[], recordId: string, checked: boolean): string[] =>
  checked ? [...ids, recordId] : ids.filter((entry) => entry !== recordId);
const focusPrompt = () => prompt.value?.focus();
const clearPrompt = () => form.setFieldValue("prompt", "");
const reset = () => form.reset();

watch(
  () => props.choices,
  (choices) => {
    if (choices === undefined) return;
    const selected = form.state.values.contextIds;
    const available = new Set(choices.map((choice) => choice.id));
    const remaining = selected.filter((recordId) => available.has(recordId));
    if (remaining.length === selected.length) return;
    form.setFieldValue("contextIds", remaining);
    emit("edit");
  },
);

defineExpose({ focusPrompt, clearPrompt, reset });
</script>

<template>
  <form @submit.prevent="submit">
    <fieldset :disabled="pending || full" class="wm:flex wm:min-w-0 wm:flex-col wm:gap-3">
      <form.Field name="prompt" :validators="validate">
        <template #default="{ field }">
          <label :for="id" class="wm:text-sm wm:font-medium">{{ t.prompt }}</label>
          <textarea
            :id="id"
            ref="prompt"
            :value="field.state.value"
            rows="4"
            class="wm:w-full wm:resize-y"
            data-testid="chat-prompt"
            :aria-invalid="field.state.meta.errors.length > 0"
            :aria-describedby="field.state.meta.errors.length > 0 ? id + '-error' : undefined"
            @blur="field.handleBlur"
            @input="
              field.handleChange(($event.target as HTMLTextAreaElement).value);
              emit('edit');
            "
          />
          <p v-if="field.state.meta.errors.length > 0" :id="id + '-error'" role="alert">
            {{ field.state.meta.errors[0] }}
          </p>
        </template>
      </form.Field>
      <form.Field name="contextIds">
        <template #default="{ field }">
          <fieldset v-if="choices?.length" class="wm:flex wm:min-w-0 wm:flex-col wm:gap-2">
            <legend class="wm:text-sm wm:font-medium">{{ t.context }}</legend>
            <label
              v-for="choice in choices"
              :key="choice.id"
              class="wm:flex wm:min-w-0 wm:items-baseline wm:gap-2"
            >
              <input
                type="checkbox"
                :checked="field.state.value.includes(choice.id)"
                :disabled="
                  field.state.value.length >= CHAT_MAX_SELECTION &&
                  !field.state.value.includes(choice.id)
                "
                data-testid="chat-context-choice"
                @change="
                  field.handleChange(
                    updateContext(
                      field.state.value,
                      choice.id,
                      ($event.target as HTMLInputElement).checked,
                    ),
                  );
                  emit('edit');
                "
              />
              <span class="wm:wrap-anywhere">{{ choice.title }}</span>
            </label>
          </fieldset>
          <p v-else-if="choices?.length === 0" class="wm:text-sm wm:text-muted">
            {{ t.emptyContext }}
          </p>
        </template>
      </form.Field>
      <UButton
        type="submit"
        class="wm:self-start"
        :label="t.review"
        :disabled="choices === undefined"
        data-testid="chat-review"
      />
    </fieldset>
  </form>
</template>
