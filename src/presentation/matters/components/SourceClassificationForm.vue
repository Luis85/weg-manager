<script setup lang="ts">
import { useForm } from "@tanstack/vue-form";
import { computed, nextTick, useTemplateRef } from "vue";
import {
  classifySourceContent,
  type ClassifiedSourceItem,
  type Source,
} from "../../../application/matters";
import { SOURCE_CLASSIFICATIONS, validateSourceClassification } from "../../../domain/matters";
import { ChoiceField, TextField } from "../../notes";
import { useCommand, useMessages } from "../../shell";
import PanelFormFooter from "./PanelFormFooter.vue";

const props = defineProps<{ source: Source; item: ClassifiedSourceItem }>();
const emit = defineEmits<{ saved: []; cancel: [] }>();
const t = useMessages().matters.sources.classification;
const root = useTemplateRef<HTMLFormElement>("root");
const command = useCommand(classifySourceContent);
const form = useForm({
  defaultValues: { classification: props.item.classification ?? "", reason: "" },
  onSubmitInvalid: () => {
    void nextTick(() => root.value?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
  },
  onSubmit: async ({ value }) => {
    const result = await command.run(props.source, props.item, value);
    if (result._tag === "success") emit("saved");
  },
});
const classification = form.useSelector((state) => state.values.classification);
const correcting = computed(
  () =>
    props.item.classification !== undefined && props.item.classification !== classification.value,
);
const validators = (key: "classification" | "reason") => ({
  onSubmit: ({ value }: { value: string }) => {
    const issue = validateSourceClassification(
      { ...form.state.values, [key]: value },
      props.item.classification,
    ).find((candidate) => candidate.key === key);
    return issue === undefined ? undefined : t.issues[issue.code];
  },
});
const choices = [
  { value: "", label: t.choose },
  ...SOURCE_CLASSIFICATIONS.map((value) => ({ value, label: t.types[value] })),
];
const submit = () => {
  if (!command.pending.value) void form.handleSubmit();
};
</script>

<template>
  <form ref="root" class="wm:flex wm:flex-col wm:gap-2" novalidate @submit.prevent="submit">
    <form.Field name="classification" :validators="validators('classification')">
      <template #default="{ field }">
        <ChoiceField
          :label="t.choice"
          :value="field.state.value"
          :options="choices"
          :error="field.state.meta.errors[0] ?? false"
          test-id="source-classification-kind"
          required
          @change="field.handleChange"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
    <form.Field
      v-if="item.classification !== undefined"
      name="reason"
      :validators="validators('reason')"
    >
      <template #default="{ field }">
        <TextField
          :label="t.reason"
          :value="field.state.value"
          :error="field.state.meta.errors[0] ?? false"
          test-id="source-classification-reason"
          :required="correcting"
          @change="field.handleChange"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
    <PanelFormFooter
      :message="command.message.value"
      :cancel="t.cancel"
      :apply="t.save"
      :pending="command.pending.value"
      :blocked="command.pending.value"
      apply-id="source-classification-save"
      @cancel="emit('cancel')"
    />
  </form>
</template>
