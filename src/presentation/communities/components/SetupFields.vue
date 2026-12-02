<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import UFormField from "@nuxt/ui/components/FormField.vue";
import UInput from "@nuxt/ui/components/Input.vue";
import { useForm } from "@tanstack/vue-form";
import { computed, nextTick, shallowRef, useId, useTemplateRef } from "vue";
import { describeCommunityIssue } from "../../../application/communities";
import {
  colorOwners,
  normalizeShortCode,
  validateCommunity,
  type CommunityFieldIssue,
  type CommunityInput,
} from "../../../domain/communities";
import { useMessages } from "../../shell";
import { emptySetupInput } from "../use-setup-draft";
import ColorField from "./ColorField.vue";
import SetupFieldActions from "./SetupFieldActions.vue";

type Field = "name" | "kind" | "short_code" | "unit_label" | "color";
type Action = "more" | "review" | "save";

const props = defineProps<{
  initial: CommunityInput;
  mode: "entry" | "edit" | "details";
  others: Parameters<typeof validateCommunity>[1]["others"];
  issues: readonly CommunityFieldIssue[];
  pending: boolean;
  allowEmpty: boolean;
}>();
const emit = defineEmits<{
  input: [values: CommunityInput];
  submit: [values: CommunityInput, action: Action];
  back: [];
}>();
const messages = useMessages();
const t = messages.communities;
const root = useTemplateRef<HTMLFormElement>("root");
const suggestionsId = useId();
const action = shallowRef<Action>("review");
const details = computed(() => props.mode === "details");
const editing = computed(() => props.mode !== "entry");
const base: readonly Exclude<Field, "color">[] = ["name", "kind"];
const advanced: readonly Exclude<Field, "color">[] = [...base, "short_code", "unit_label"];
const fields = computed(() => (details.value ? advanced : base));
const taken = computed(() => colorOwners(props.others));
const actionLabel = computed(() => {
  if (details.value) return t.setup.saveDetails;
  return editing.value ? t.setup.saveEntry : t.setup.review;
});
const firstInvalid = () =>
  nextTick(() => root.value?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
const form = useForm({
  defaultValues: { ...props.initial },
  listeners: { onChange: ({ formApi }) => emit("input", formApi.state.values) },
  onSubmitInvalid: () => void firstInvalid(),
  onSubmit: ({ value }) => emit("submit", value, action.value),
});
const shortCode = form.useSelector(({ values }) => values.short_code);
const original = { ...props.initial };
const issueText = (key: Field, value: string, localError: unknown): string | false => {
  if (typeof localError === "string") return localError;
  const issue = props.issues.find((each) => each.key === key && value === original[key]);
  return issue === undefined ? false : describeCommunityIssue(issue, messages);
};
const validators = (key: Field) => ({
  onSubmit: ({ value }: { value: string }) => {
    const values = { ...form.state.values, [key]: value };
    if (action.value === "review" && props.allowEmpty && emptySetupInput(values)) return undefined;
    const issue = validateCommunity(values, { others: props.others }).find(
      (each) => each.key === key,
    );
    return issue === undefined ? undefined : describeCommunityIssue(issue, messages);
  },
});
const submit = (requested: Action) => {
  if (props.pending) return;
  action.value = requested;
  void form.handleSubmit();
};
const placeholder = (key: Field) => (key === "name" ? { placeholder: t.setup.nameExample } : {});
const textValue = (key: Field, value: string | number) =>
  key === "short_code" ? normalizeShortCode(String(value)) : String(value);
</script>

<template>
  <form
    ref="root"
    class="wm:flex wm:flex-col wm:gap-4"
    novalidate
    data-testid="setup-fields"
    @submit.prevent="submit(editing ? 'save' : 'review')"
  >
    <form.Field v-for="key in fields" :key="key" :name="key" :validators="validators(key)">
      <template #default="{ field }">
        <UFormField
          :label="t.fields[key]"
          :name="field.name"
          :error="issueText(key, field.state.value, field.state.meta.errors[0])"
        >
          <UInput
            :model-value="field.state.value"
            v-bind="placeholder(key)"
            :readonly="pending"
            class="wm:w-full"
            aria-required="true"
            :data-testid="`setup-field-${key}`"
            @update:model-value="
              (value: string | number) => field.handleChange(textValue(key, value))
            "
            @blur="field.handleBlur"
          />
        </UFormField>
      </template>
    </form.Field>
    <div
      class="wm:flex wm:flex-wrap wm:items-center wm:gap-1.5"
      role="group"
      :aria-labelledby="suggestionsId"
    >
      <span :id="suggestionsId" class="wm:text-xs wm:text-muted">{{ t.suggestions }}</span>
      <UButton
        v-for="pair in t.builtInKinds"
        :key="pair.kind"
        type="button"
        size="xs"
        color="neutral"
        variant="soft"
        :label="pair.kind"
        :aria-disabled="pending ? 'true' : undefined"
        data-testid="setup-kind-suggestion"
        @click="!pending && form.setFieldValue('kind', pair.kind)"
      />
    </div>
    <form.Field v-if="details" name="color" :validators="validators('color')">
      <template #default="{ field }">
        <ColorField
          :model-value="field.state.value"
          :short-code="shortCode"
          :taken="taken"
          :error="issueText('color', field.state.value, field.state.meta.errors[0])"
          @update:model-value="(value) => !pending && field.handleChange(value)"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
    <slot />
    <SetupFieldActions
      :editing="editing"
      :pending="pending"
      :label="actionLabel"
      @back="emit('back')"
      @more="submit('more')"
    />
  </form>
</template>
