<script setup lang="ts">
import { useForm } from "@tanstack/vue-form";
import { computed, nextTick, useTemplateRef } from "vue";
import type { Matter } from "../../../application/matters";
import {
  assignEscalationStep,
  type Dispatch,
  type EscalationAssignment,
} from "../../../application/outbox";
import { ESCALATION_STAGES, validateEscalationAssignment } from "../../../domain/outbox";
import { ChoiceField, TextField } from "../../notes";
import { useCommand, useMessages } from "../../shell";
import EscalationFormFooter from "./EscalationFormFooter.vue";

const props = defineProps<{
  matter: Matter;
  dispatch: Dispatch;
  previous: EscalationAssignment | undefined;
}>();
const emit = defineEmits<{ saved: []; cancel: [] }>();
const t = useMessages().week.escalation;
const root = useTemplateRef<HTMLFormElement>("root");
const command = useCommand(assignEscalationStep);
const stages = [
  { value: "", label: t.chooseStage },
  ...ESCALATION_STAGES.map((stage) => ({ value: stage, label: t.stages[stage] })),
  { value: "not_escalation", label: t.notEscalation },
];
const defaultValues: { stage: string; responseDueOn: string } = {
  stage: props.previous?.values.stage ?? "",
  responseDueOn: props.previous?.values.response_due_on ?? "",
};
const form = useForm({
  defaultValues,
  onSubmitInvalid: () => {
    void nextTick(() => root.value?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
  },
  onSubmit: async ({ value }) => {
    const result = await command.run(props.matter, props.dispatch, value, props.previous);
    if (result._tag === "success") emit("saved");
  },
});
const stage = form.useSelector((state) => state.values.stage);
const acceptsDate = computed(() => stage.value !== "not_escalation");
const setStage = (value: string) => {
  form.setFieldValue("stage", value);
  if (value === "not_escalation") form.setFieldValue("responseDueOn", "");
};
const validators = (key: "stage" | "responseDueOn") => {
  const check = ({ value }: { value: string }) => {
    const issue = validateEscalationAssignment(
      { ...form.state.values, [key]: value },
      props.dispatch.values.sent_on ?? "",
    ).find((item) => item.key === key);
    return issue && t.issues[issue.code];
  };
  return { onChange: check, onSubmit: check };
};
const submit = () => {
  if (!command.pending.value) void form.handleSubmit();
};
</script>

<template>
  <form
    ref="root"
    class="wm:flex wm:flex-col wm:gap-2 wm:rounded-md wm:border wm:border-default wm:p-3"
    novalidate
    data-testid="escalation-assign-form"
    @submit.prevent="submit"
  >
    <form.Field name="stage" :validators="validators('stage')">
      <template #default="{ field }">
        <ChoiceField
          :label="t.stage"
          :value="field.state.value"
          :options="stages"
          :error="field.state.meta.errors[0] ?? false"
          test-id="escalation-stage"
          required
          @change="setStage"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
    <form.Field v-if="acceptsDate" name="responseDueOn" :validators="validators('responseDueOn')">
      <template #default="{ field }">
        <TextField
          type="date"
          :label="t.communicatedDue"
          :value="field.state.value"
          :error="field.state.meta.errors[0] ?? false"
          test-id="escalation-response-due"
          @change="field.handleChange"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
    <EscalationFormFooter
      :label="t.assignSave"
      test-id="escalation-assign-save"
      :pending="command.pending.value"
      :message="command.message.value"
      @cancel="emit('cancel')"
    />
  </form>
</template>
