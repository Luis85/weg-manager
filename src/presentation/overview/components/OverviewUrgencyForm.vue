<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useForm } from "@tanstack/vue-form";
import { computed, nextTick, onScopeDispose, useTemplateRef, watchEffect } from "vue";
import { setMatterUrgency, type Matter } from "../../../application/matters";
import {
  URGENCY_REASONS,
  validateMatterUrgency,
  type MatterUrgencyInput,
} from "../../../domain/matters";
import { ChoiceField, TextField } from "../../notes";
import { ErrorNotice, useCommand, useMessages } from "../../shell";

const props = defineProps<{ matter: Matter; community: string }>();
const emit = defineEmits<{
  saved: [];
  cancel: [];
  dirty: [value: boolean];
  busy: [value: boolean];
}>();
const t = useMessages().overview.urgency;
const root = useTemplateRef<HTMLFormElement>("root");
const command = useCommand(setMatterUrgency);
const initial: MatterUrgencyInput = {
  urgency: props.matter.values.urgency ?? "",
  reason: props.matter.values.urgency_reason ?? "",
  note: props.matter.values.urgency_note ?? "",
};
const prepared = (value: MatterUrgencyInput): MatterUrgencyInput => ({
  ...value,
  reason: value.urgency === "urgent" ? value.reason : "",
  note: value.urgency === "" ? "" : value.note,
});
const form = useForm({
  defaultValues: initial,
  onSubmitInvalid: () => {
    void nextTick(() => root.value?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
  },
  onSubmit: async ({ value }) => {
    const outcome = await command.run(props.matter, prepared(value));
    if (outcome._tag === "success") emit("saved");
  },
});
const mode = form.useSelector((state) => state.values.urgency);
const reason = form.useSelector((state) => state.values.reason);
const dirty = form.useSelector((state) => state.isDirty);
const noteRequired = computed(() => mode.value === "deferred" || reason.value === "other");
const changeMode = (next: string) => {
  if (mode.value === next) return;
  form.setFieldValue("urgency", next);
  form.setFieldValue("note", "");
};
const cancel = () => {
  if (!command.pending.value) emit("cancel");
};
const formState = computed(() => [dirty.value, command.pending.value] as const);
watchEffect(() => {
  const [edited, saving] = formState.value;
  emit("dirty", edited);
  emit("busy", saving);
});
onScopeDispose(() => {
  emit("dirty", false);
  emit("busy", false);
});
const submit = () => (command.pending.value ? undefined : form.handleSubmit());
const validators = (key: keyof MatterUrgencyInput) => ({
  onSubmit: ({ value }: { value: string }) => {
    const problem = validateMatterUrgency(prepared({ ...form.state.values, [key]: value })).find(
      (issue) => issue.key === key,
    );
    return problem === undefined ? undefined : t.issues[problem.code];
  },
});
const modes = [
  { value: "", label: t.automatic },
  { value: "urgent", label: t.urgent },
  { value: "deferred", label: t.deferred },
];
const reasons = [
  { value: "", label: t.chooseReason },
  ...URGENCY_REASONS.map((value) => ({ value, label: t.reasons[value] })),
];
</script>

<template>
  <form
    ref="root"
    class="wm:flex wm:flex-col wm:gap-4 wm:p-4 wm:sm:p-6"
    novalidate
    data-testid="overview-urgency-form"
    @submit.prevent="submit"
  >
    <div class="wm:flex wm:flex-col wm:gap-1">
      <p class="wm:text-sm wm:font-semibold">{{ matter.values.outcome ?? matter.fileName }}</p>
      <p class="wm:text-xs wm:text-muted">{{ community }}</p>
    </div>
    <form.Field name="urgency" :validators="validators('urgency')">
      <template #default="{ field }">
        <ChoiceField
          :label="t.mode"
          :options="modes"
          :value="field.state.value"
          :error="field.state.meta.errors[0] ?? false"
          test-id="overview-urgency-mode"
          autofocus
          @change="changeMode"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
    <form.Field v-if="mode === 'urgent'" name="reason" :validators="validators('reason')">
      <template #default="{ field }">
        <ChoiceField
          :label="t.reason"
          :options="reasons"
          :value="field.state.value"
          :error="field.state.meta.errors[0] ?? false"
          test-id="overview-urgency-reason"
          required
          @change="field.handleChange"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
    <form.Field v-if="mode !== ''" name="note" :validators="validators('note')">
      <template #default="{ field }">
        <TextField
          :label="t.note"
          :value="field.state.value"
          :error="field.state.meta.errors[0] ?? false"
          :required="noteRequired"
          test-id="overview-urgency-note"
          @change="field.handleChange"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
    <ErrorNotice v-if="command.message.value" :message="command.message.value" />
    <div class="wm:flex wm:justify-end wm:gap-2">
      <UButton
        type="button"
        color="neutral"
        variant="outline"
        :label="t.cancel"
        :aria-disabled="command.pending.value ? 'true' : undefined"
        @click="cancel"
      />
      <UButton
        type="submit"
        :label="t.save"
        :aria-disabled="command.pending.value ? 'true' : undefined"
        data-testid="overview-urgency-save"
      />
    </div>
  </form>
</template>
