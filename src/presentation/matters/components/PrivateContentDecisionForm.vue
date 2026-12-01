<script setup lang="ts">
import { useForm } from "@tanstack/vue-form";
import { computed, nextTick, shallowRef, useId, useTemplateRef } from "vue";
import type { RemovalReference, RetentionDecision } from "../../../application/matters";
import type { UserMessage } from "../../../application/shell";
import { RETENTION_REASONS, validateRetentionDecision } from "../../../domain/matters";
import { ChoiceField } from "../../notes";
import { useMessages } from "../../shell";
import type { PrivateTextSelection } from "../private-content";
import PanelFormFooter from "./PanelFormFooter.vue";
import PrivateContentReferences from "./PrivateContentReferences.vue";
import PrivateContentTextSelection from "./PrivateContentTextSelection.vue";

const props = defineProps<{
  references: readonly RemovalReference[];
  text: string | undefined;
  original: string | undefined;
  blocked: boolean;
  pending: boolean;
  message: UserMessage | undefined;
}>();
const emit = defineEmits<{
  decide: [decision: RetentionDecision, selection: PrivateTextSelection | undefined];
  cancel: [];
}>();
const t = useMessages().matters.privateContent;
const options = ["retain", "remove"] as const;
const decisions = [
  { value: "", label: t.choose },
  ...options.map((value) => ({ value, label: t.decisions[value] })),
];
const reasons = [
  { value: "", label: t.choose },
  ...RETENTION_REASONS.map((value) => ({ value, label: t.reasons[value] })),
];
const selection = shallowRef<PrivateTextSelection>();
const confirmationId = useId();
const root = useTemplateRef<HTMLFormElement>("root");
const form = useForm({
  defaultValues: { decision: "", reason: "", confirmed: false },
  onSubmitInvalid: () => {
    void nextTick(() => root.value?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
  },
  onSubmit: ({ value }) => {
    if (blocked.value || validateRetentionDecision(value) !== undefined) return;
    const decision = options.find((option) => option === value.decision);
    const reason = RETENTION_REASONS.find((option) => option === value.reason);
    if (decision === undefined || reason === undefined) return;
    emit("decide", { decision, reason, confirmed: value.confirmed }, selection.value);
  },
});
const current = form.useSelector((state) => state.values);
const decision = computed(() => options.find((option) => option === current.value.decision));
const cannotRemove = computed(
  () => props.blocked || (props.text !== undefined && selection.value === undefined),
);
const blocked = computed(
  () => props.pending || (decision.value === "remove" && cannotRemove.value),
);
const validators = (key: "decision" | "reason") => ({
  onSubmit: ({ value }: { value: string }) =>
    validateRetentionDecision({ ...form.state.values, [key]: value }) === key
      ? t.issues[key]
      : undefined,
});
const confirmation = {
  onSubmit: ({ value }: { value: boolean }) =>
    validateRetentionDecision({ ...form.state.values, confirmed: value }) === "confirmation"
      ? t.issues.confirmation
      : undefined,
};
const selectText = (selected: PrivateTextSelection | undefined) => {
  selection.value = selected;
  form.setFieldValue("confirmed", false);
};
const choose = (field: "decision" | "reason", value: string) => {
  form.setFieldValue(field, value);
  form.setFieldValue("confirmed", false);
};
const submit = () => {
  if (!blocked.value) void form.handleSubmit();
};
</script>

<template>
  <form ref="root" class="wm:flex wm:flex-col wm:gap-3" novalidate @submit.prevent="submit">
    <PrivateContentTextSelection v-if="text !== undefined" :text="text" @select="selectText" />
    <div v-else class="wm:flex wm:flex-col wm:gap-1">
      <p class="wm:text-sm wm:font-medium">{{ t.original }}</p>
      <p class="wm:font-mono wm:wrap-break-word" data-testid="retention-original">{{ original }}</p>
    </div>
    <PrivateContentReferences
      :references="references"
      :original="original !== undefined"
      :blocked="props.blocked"
    />
    <form.Field name="decision" :validators="validators('decision')">
      <template #default="{ field }">
        <ChoiceField
          :label="t.decision"
          :value="field.state.value"
          :options="decisions"
          :error="field.state.meta.errors[0] ?? false"
          test-id="retention-decision"
          required
          :disabled="pending"
          @change="choose('decision', $event)"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
    <form.Field name="reason" :validators="validators('reason')">
      <template #default="{ field }">
        <ChoiceField
          :label="t.reason"
          :value="field.state.value"
          :options="reasons"
          :error="field.state.meta.errors[0] ?? false"
          test-id="retention-reason"
          required
          :disabled="pending"
          @change="choose('reason', $event)"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
    <form.Field name="confirmed" :validators="confirmation">
      <template #default="{ field }">
        <div v-if="decision !== undefined" class="wm:flex wm:flex-col wm:gap-1">
          <label class="wm:flex wm:items-center wm:gap-2">
            <input
              type="checkbox"
              :checked="field.state.value"
              :disabled="pending"
              :aria-describedby="field.state.meta.errors[0] ? confirmationId : undefined"
              :aria-invalid="field.state.meta.errors[0] ? 'true' : undefined"
              data-testid="retention-confirmation"
              @change="field.handleChange(($event.target as HTMLInputElement).checked)"
            />
            {{ t.confirmation[decision] }}
          </label>
          <p
            v-if="field.state.meta.errors[0]"
            :id="confirmationId"
            class="wm:text-sm wm:text-error"
          >
            {{ field.state.meta.errors[0] }}
          </p>
        </div>
      </template>
    </form.Field>
    <PanelFormFooter
      :message="message"
      :cancel="t.cancel"
      :apply="t.save[decision ?? 'retain']"
      :pending="pending"
      :blocked="blocked"
      apply-id="retention-save"
      @cancel="emit('cancel')"
    />
  </form>
</template>
