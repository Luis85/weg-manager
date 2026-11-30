<script setup lang="ts">
import UFormField from "@nuxt/ui/components/FormField.vue";
import UTextarea from "@nuxt/ui/components/Textarea.vue";
import { useForm } from "@tanstack/vue-form";
import { computed, nextTick, useTemplateRef } from "vue";
import {
  approveAcuteEscalation,
  pauseEscalation,
  type EscalationCase,
  type EscalationDecision,
  type ReviewedEscalation,
} from "../../../application/outbox";
import { validEscalationReason, validateEscalationPause } from "../../../domain/outbox";
import type { CalendarDay } from "../../../domain/shell";
import { addDays } from "../../../domain/week";
import { TextField } from "../../notes";
import { useCommand, useMessages } from "../../shell";
import EscalationFormFooter from "./EscalationFormFooter.vue";

const props = defineProps<{
  mode: "acute" | "pause";
  entry: EscalationCase;
  reviewed: ReviewedEscalation | undefined;
  today: CalendarDay;
  previousPause: EscalationDecision | undefined;
}>();
const emit = defineEmits<{ saved: []; cancel: [] }>();
const t = useMessages().week.escalation.approvals;
const root = useTemplateRef<HTMLFormElement>("root");
const acute = useCommand(approveAcuteEscalation);
const pause = useCommand(pauseEscalation);
const pausing = computed(() => props.mode === "pause");
const command = props.mode === "pause" ? pause : acute;
const reasonId = computed(() =>
  pausing.value ? "escalation-pause-reason" : "escalation-acute-reason",
);
const saveId = computed(() => (pausing.value ? "escalation-pause-save" : "escalation-acute-save"));
const form = useForm({
  defaultValues: {
    reason: props.previousPause?.values.reason ?? "",
    resumeOn: props.previousPause?.values.resume_on ?? addDays(props.today, 7),
  },
  onSubmitInvalid: () => {
    void nextTick(() => root.value?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
  },
  onSubmit: async ({ value }) => {
    if (pausing.value) {
      const result = await pause.run(props.entry, value);
      if (result._tag === "success") emit("saved");
    } else if (props.reviewed !== undefined) {
      const result = await acute.run(props.reviewed, value.reason);
      if (result._tag === "success") emit("saved");
    }
  },
});
const pauseIssues = {
  "reason.required": t.pauseMissing,
  "resume.invalid": t.resumeInvalid,
  "resume.not-future": t.resumeFuture,
};
const validators = (key: "reason" | "resumeOn") => {
  const check = ({ value }: { value: string }) => {
    if (!pausing.value) return validEscalationReason(value) ? undefined : t.acuteMissing;
    const problem = validateEscalationPause(
      { ...form.state.values, [key]: value },
      props.today,
    ).find((issue) => issue.key === key);
    return problem && pauseIssues[problem.code];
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
    @submit.prevent="submit"
  >
    <form.Field name="reason" :validators="validators('reason')">
      <template #default="{ field }">
        <UFormField
          :label="pausing ? t.pauseReason : t.acuteReason"
          :error="field.state.meta.errors[0] ?? false"
        >
          <UTextarea
            class="wm:w-full"
            :rows="2"
            :model-value="field.state.value"
            aria-required="true"
            :data-testid="reasonId"
            @update:model-value="(value: string) => field.handleChange(value)"
            @blur="field.handleBlur"
          />
        </UFormField>
      </template>
    </form.Field>
    <form.Field v-if="pausing" name="resumeOn" :validators="validators('resumeOn')">
      <template #default="{ field }">
        <TextField
          type="date"
          :label="t.resumeOn"
          :value="field.state.value"
          :error="field.state.meta.errors[0] ?? false"
          test-id="escalation-resume-on"
          required
          @change="field.handleChange"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
    <EscalationFormFooter
      :label="pausing ? t.pauseSave : t.acuteSave"
      :test-id="saveId"
      :pending="command.pending.value"
      :message="command.message.value"
      @cancel="emit('cancel')"
    />
  </form>
</template>
