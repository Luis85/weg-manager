<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useForm } from "@tanstack/vue-form";
import { nextTick, onMounted, useTemplateRef } from "vue";
import type { UserMessage } from "../../../application/shell";
import FinanceField from "./FinanceField.vue";
import FinanceTargets from "./FinanceTargets.vue";
import { ErrorNotice, useMessages } from "../../shell";
import type { Draft, InputField, Option } from "../form-fields";

const props = defineProps<{
  title: string;
  formId: string;
  saveId: string;
  saveLabel?: string;
  fields: readonly InputField[];
  targets?: readonly Option[];
  initial: Draft;
  validate: (values: Draft) => readonly string[];
  pending: boolean;
  message: UserMessage | undefined;
}>();
const emit = defineEmits<{ submit: [values: Draft]; cancel: [] }>();
const root = useTemplateRef<HTMLFormElement>("root");
const t = useMessages().finance;
const focus = (selector: string) => {
  void nextTick(() => root.value?.querySelector<HTMLElement>(selector)?.focus());
};
onMounted(() => focus("input,select,button[type=submit]"));
const form = useForm({
  defaultValues: { ...props.initial },
  validators: {
    onSubmit: ({ value }) => (props.validate(value).length > 0 ? t.invalid : undefined),
  },
  onSubmitInvalid: () => focus("[aria-invalid=true]"),
  onSubmit: ({ value }) => emit("submit", value),
});
const validators = (key: string) => ({
  onSubmit: ({ value }: { value: string | undefined }) =>
    props.validate({ ...form.state.values, [key]: value ?? "" }).includes(key)
      ? t.invalid
      : undefined,
});
const values = form.useSelector((state) => state.values);
const required = (item: InputField) =>
  item.required === true || item.requiredWhen?.(values.value) === true;
const error = form.useSelector((state) => state.errorMap.onSubmit);
const submit = () => {
  if (!props.pending) void form.handleSubmit();
};
</script>

<template>
  <form
    ref="root"
    novalidate
    :data-testid="formId"
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-3 wm:rounded-md wm:border wm:border-default wm:p-3"
    @submit.prevent="submit"
  >
    <h3 class="wm:text-sm wm:font-semibold">{{ title }}</h3>
    <slot />
    <div class="wm:grid wm:min-w-0 wm:gap-3 wm:sm:grid-cols-2">
      <form.Field
        v-for="item in fields"
        :key="item.name"
        :name="item.name"
        :validators="validators(item.name)"
      >
        <template #default="{ field }">
          <FinanceField
            :item="item"
            :value="field.state.value"
            :error="field.state.meta.errors[0]"
            :pending="pending"
            :required="required(item)"
            @change="field.handleChange"
            @blur="field.handleBlur"
          />
        </template>
      </form.Field>
    </div>
    <FinanceTargets
      v-if="targets?.length"
      :targets="targets"
      :values="values"
      :pending="pending"
      @change="(key, value) => form.setFieldValue(key, value)"
    />
    <p v-if="error" role="alert" class="wm:text-sm wm:text-error">{{ error }}</p>
    <ErrorNotice v-if="message" :message="message" />
    <div class="wm:flex wm:justify-end wm:gap-2">
      <UButton
        type="button"
        variant="outline"
        color="neutral"
        :label="t.cancel"
        :aria-disabled="pending"
        @click="!pending && emit('cancel')"
      />
      <UButton
        type="submit"
        :label="saveLabel ?? t.save"
        :data-testid="saveId"
        :aria-disabled="pending"
      />
    </div>
  </form>
</template>
