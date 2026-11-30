<script setup lang="ts">
import { useForm } from "@tanstack/vue-form";
import { computed, nextTick, onScopeDispose, useTemplateRef, watchEffect } from "vue";
import { recordReaction, type Matter } from "../../../application/matters";
import {
  REACTION_KINDS,
  canAcceptReactionDate,
  validateReaction,
  type ReactionInput,
  type ReactionKind,
} from "../../../domain/matters";
import { ChoiceField, TextField } from "../../notes";
import { useCommand, useMessages } from "../../shell";
import { useReactionProof } from "../use-reaction-proof";
import PanelFormFooter from "./PanelFormFooter.vue";
import ReactionConfirmation from "./ReactionConfirmation.vue";
import ReactionSourceReview from "./ReactionSourceReview.vue";

const props = defineProps<{ matter: Matter; today: string }>();
const emit = defineEmits<{
  saved: [kind: ReactionKind];
  cancel: [];
  dirty: [value: boolean];
  pending: [value: boolean];
}>();
const messages = useMessages().matters;
const t = messages.reactions;
const root = useTemplateRef<HTMLFormElement>("root");
const command = useCommand(recordReaction);
const defaults: ReactionInput = {
  kind: "",
  text: "",
  occurredOn: "",
  sourceId: "",
  sourceOrigin: "",
  dueOn: "",
  remaining: "",
  confirmed: false,
};
const input = (values: ReactionInput): ReactionInput => ({
  ...values,
  sourceOrigin: values.sourceId === "" ? values.sourceOrigin : "",
  dueOn: values.kind === "new_date" ? values.dueOn : "",
  remaining: values.kind === "partial" ? values.remaining : "",
});
const form = useForm({
  defaultValues: defaults,
  onSubmitInvalid: () => {
    void nextTick(() => root.value?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
  },
  onSubmit: async ({ value }) => {
    const result = await command.run(props.matter, input(value), evidence.proof.value);
    if (result._tag === "success") emit("saved", value.kind as ReactionKind);
  },
});
const validators = <Key extends keyof ReactionInput>(key: Key) => ({
  onSubmit: ({ value }: { value: ReactionInput[Key] }) => {
    const issue = validateReaction(input({ ...form.state.values, [key]: value }), props.today).find(
      (each) => each.key === key,
    );
    return issue === undefined ? undefined : t.issues[issue.code];
  },
});
const changed = (write: (value: string) => void, value: string) => {
  write(value);
  if (form.state.values.confirmed) form.setFieldValue("confirmed", false);
};
const kind = form.useSelector((state) => state.values.kind);
const sourceId = form.useSelector((state) => state.values.sourceId);
const evidence = useReactionProof(
  () => props.matter,
  () => {
    form.setFieldValue("sourceId", "");
    form.setFieldValue("confirmed", false);
  },
);
const proofUnavailable = computed(
  () => sourceId.value !== "" && evidence.proof.value === undefined,
);
const saveDisabled = computed(() => proofUnavailable.value || command.pending.value);
const submit = () => (saveDisabled.value ? undefined : form.handleSubmit());
const dirty = form.useSelector((state) => state.isDirty);
watchEffect(
  () => {
    emit("dirty", dirty.value);
    emit("pending", command.pending.value);
  },
  { flush: "sync" },
);
onScopeDispose(() => {
  emit("dirty", false);
  emit("pending", false);
});

const fulfilment = computed(() => kind.value === "fulfilment");
const acceptsDate = computed(() => kind.value === "new_date");
const confirms = computed(() => fulfilment.value || acceptsDate.value);
const partial = computed(() => kind.value === "partial");
const textLabel = computed(() => {
  if (fulfilment.value) return t.proof;
  return partial.value ? t.delivered : t.text;
});
const confirmationLabel = computed(() => (fulfilment.value ? t.confirm : t.accept));
const applicable = (value: ReactionKind): boolean => {
  if (value === "new_date") return canAcceptReactionDate(props.matter.values);
  if (value === "fulfilment") return props.matter.values.outcome !== undefined;
  return true;
};
const kinds = [
  { value: "", label: t.chooseKind },
  ...REACTION_KINDS.filter(applicable).map((value) => ({ value, label: t.kinds[value] })),
];
const options = computed(() => [
  { value: "", label: t.chooseOrigin },
  ...evidence.sources.value.flatMap(({ id, values, fileName }) =>
    id === undefined ? [] : [{ value: id, label: values.subject ?? fileName }],
  ),
]);
const chooseSource = (write: (value: string) => void, value: string) => {
  evidence.choose(value);
  if (value !== "") form.setFieldValue("sourceOrigin", "");
  changed(write, value);
};

type Field = {
  name: "text" | "occurredOn" | "sourceOrigin" | "dueOn" | "remaining";
  label: string;
  id: string;
  type?: "date";
  required: boolean;
  show: boolean;
};
const fields = computed(() =>
  (
    [
      {
        name: "sourceOrigin",
        label: t.origin,
        id: "origin",
        required: true,
        show: sourceId.value === "",
      },
      { name: "text", label: textLabel.value, id: "text", required: true, show: true },
      {
        name: "occurredOn",
        label: t.date,
        id: "date",
        type: "date",
        required: fulfilment.value,
        show: true,
      },
      {
        name: "dueOn",
        label: t.due,
        id: "due",
        type: "date",
        required: true,
        show: acceptsDate.value,
      },
      {
        name: "remaining",
        label: t.remaining,
        id: "remaining",
        required: true,
        show: partial.value,
      },
    ] satisfies Field[]
  ).filter((field) => field.show),
);
</script>

<template>
  <form
    ref="root"
    class="wm:flex wm:min-h-full wm:flex-col wm:gap-4 wm:p-4 wm:sm:p-6"
    novalidate
    data-testid="reaction-form"
    @submit.prevent="submit"
  >
    <form.Field name="kind" :validators="validators('kind')">
      <template #default="{ field }">
        <ChoiceField
          :label="t.kind"
          :options="kinds"
          :value="field.state.value"
          :error="field.state.meta.errors[0] ?? false"
          test-id="reaction-kind"
          required
          autofocus
          @change="(value) => changed(field.handleChange, value)"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
    <p v-if="fulfilment" data-testid="reaction-outcome" class="wm:text-sm">
      <strong>{{ t.outcome }}</strong>
      {{ matter.values.outcome }}
    </p>
    <form.Field name="sourceId" :validators="validators('sourceId')">
      <template #default="{ field }">
        <ChoiceField
          :label="t.source"
          :options="options"
          :value="field.state.value"
          :error="field.state.meta.errors[0] ?? false"
          test-id="reaction-source"
          @change="(value) => chooseSource(field.handleChange, value)"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
    <ReactionSourceReview
      :source="evidence.selected.value"
      :changed="evidence.changed.value"
      :pending="evidence.read.pending.value"
      :message="evidence.read.message.value"
    />
    <form.Field
      v-for="entry in fields"
      :key="entry.name"
      :name="entry.name"
      :validators="validators(entry.name)"
    >
      <template #default="{ field }">
        <TextField
          :label="entry.label"
          :value="field.state.value"
          :error="field.state.meta.errors[0] ?? false"
          :type="entry.type ?? 'text'"
          :test-id="`reaction-${entry.id}`"
          :required="entry.required"
          @change="(value) => changed(field.handleChange, value)"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
    <form.Field v-if="confirms" name="confirmed" :validators="validators('confirmed')">
      <template #default="{ field }">
        <ReactionConfirmation
          :label="confirmationLabel"
          :checked="field.state.value"
          :error="field.state.meta.errors[0]"
          :disabled="proofUnavailable"
          @change="field.handleChange"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
    <PanelFormFooter
      :message="command.message.value"
      :cancel="messages.history.cancel"
      :apply="t.save"
      :pending="command.pending.value"
      :blocked="saveDisabled"
      apply-id="reaction-save"
      @cancel="emit('cancel')"
    />
  </form>
</template>
