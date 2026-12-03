<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import UFormField from "@nuxt/ui/components/FormField.vue";
import UTextarea from "@nuxt/ui/components/Textarea.vue";
import { useForm } from "@tanstack/vue-form";
import { computed, nextTick, onScopeDispose, useTemplateRef, watch } from "vue";
import { decisionFollowUpPreview, type DecisionCard } from "../../../application/week";
import { validateFollowUpMessage } from "../../../domain/week";
import { ChoiceField } from "../../notes";
import { useMessages } from "../../shell";
import type { DecisionRecipient } from "../use-decision-recipients";
import type { FollowUpApproval, QueuedFollowUp } from "../use-follow-up-batch";

const props = defineProps<{
  card: DecisionCard;
  preview: NonNullable<ReturnType<typeof decisionFollowUpPreview>>;
  entry: QueuedFollowUp | undefined;
  choices: readonly DecisionRecipient[];
  blocked: boolean;
}>();
const emit = defineEmits<{ stage: [entry: FollowUpApproval]; dirty: [value: boolean] }>();
const t = useMessages().week.followUp;
const root = useTemplateRef<HTMLFormElement>("root");
const recipients = computed(() => [{ value: "", label: t.chooseRecipient }, ...props.choices]);

const form = useForm({
  defaultValues: {
    messageEnabled: props.entry?.message !== undefined,
    recipientId: props.entry?.message?.recipientId ?? "",
    body: props.entry?.message?.body ?? props.preview.messageBody,
  },
  onSubmitInvalid: () => {
    void nextTick(() => root.value?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
  },
  onSubmit: ({ value }) => {
    const base = { card: props.card, todoTitle: props.preview.todoTitle };
    if (!value.messageEnabled) {
      emit("stage", base);
      return;
    }
    const recipient = props.choices.find(({ value: id }) => id === value.recipientId);
    if (recipient === undefined) return;
    emit("stage", {
      ...base,
      message: { recipientId: recipient.value, body: value.body },
      recipientName: recipient.label,
    });
  },
});
const submit = () => {
  if (!props.blocked) void form.handleSubmit();
};
const dirty = form.useSelector((state) => state.isDirty);
watch(dirty, (value) => emit("dirty", value), { immediate: true });
onScopeDispose(() => emit("dirty", false));

const enabled = form.useSelector((state) => state.values.messageEnabled);
const setEnabled = (value: boolean) => {
  form.setFieldValue("messageEnabled", value);
  if (value) return;
  form.resetField("recipientId");
  form.resetField("body");
};
const recipientIssue = ({ value }: { value: string }) => {
  if (!enabled.value) return undefined;
  const hasRecipient = props.choices.some(({ value: id }) => id === value);
  const issues = validateFollowUpMessage(hasRecipient ? value : "", form.state.values.body);
  return issues.recipientId === undefined ? undefined : t.recipientRequired;
};
const messageIssue = ({ value }: { value: string }) => {
  if (!enabled.value) return undefined;
  const issues = validateFollowUpMessage(form.state.values.recipientId, value);
  return issues.body === undefined ? undefined : t.messageRequired;
};
</script>

<template>
  <form
    ref="root"
    class="wm:flex wm:min-w-0 wm:flex-col wm:items-start wm:gap-3 wm:wrap-anywhere"
    data-testid="decision-follow-up-form"
    @submit.prevent="submit"
  >
    <dl class="wm:flex wm:flex-col wm:gap-2 wm:text-sm">
      <div>
        <dt class="wm:font-semibold">{{ t.todo }}</dt>
        <dd data-testid="decision-follow-up-todo">{{ preview.todoTitle }}</dd>
      </div>
      <div v-if="preview.internalContext">
        <dt class="wm:font-semibold">{{ t.internal }}</dt>
        <dd class="wm:whitespace-pre-wrap" data-testid="decision-follow-up-internal">
          {{ preview.internalContext }}
        </dd>
      </div>
    </dl>
    <label class="wm:flex wm:items-center wm:gap-2 wm:text-sm wm:@max-[448px]/sheet:min-h-[44px]">
      <input
        type="checkbox"
        :checked="enabled"
        data-testid="decision-follow-up-message"
        @change="setEnabled(($event.target as HTMLInputElement).checked)"
      />
      {{ t.includeMessage }}
    </label>
    <template v-if="enabled">
      <p v-if="choices.length === 0" class="wm:text-sm wm:text-warning">{{ t.noRecipients }}</p>
      <form.Field
        name="recipientId"
        :validators="{ onChange: recipientIssue, onSubmit: recipientIssue }"
      >
        <template #default="{ field }">
          <ChoiceField
            class="wm:w-full"
            :label="t.recipient"
            :value="field.state.value"
            :options="recipients"
            :error="field.state.meta.errors[0] ?? false"
            test-id="decision-follow-up-recipient"
            required
            @change="field.handleChange"
            @blur="field.handleBlur"
          />
        </template>
      </form.Field>
      <form.Field name="body" :validators="{ onChange: messageIssue, onSubmit: messageIssue }">
        <template #default="{ field }">
          <UFormField
            class="wm:w-full"
            :label="t.body"
            :help="t.messageHint"
            :error="field.state.meta.errors[0] ?? false"
          >
            <UTextarea
              class="wm:w-full"
              :model-value="field.state.value"
              :rows="4"
              aria-required="true"
              data-testid="decision-follow-up-message-body"
              @update:model-value="(next: string) => field.handleChange(next)"
            />
          </UFormField>
        </template>
      </form.Field>
    </template>
    <UButton
      type="submit"
      :label="t.stage"
      :aria-disabled="blocked ? 'true' : undefined"
      data-testid="decision-follow-up-stage"
    />
  </form>
</template>
