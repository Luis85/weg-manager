<script setup lang="ts">
import { useId } from "vue";
import type { DispatchPreview } from "../../../application/outbox";
import { ChoiceField, TextField } from "../../notes";
import { useMessages } from "../../shell";
import type { DispatchFormFields } from "../use-dispatch-form";

const props = defineProps<{ recipient: DispatchPreview["recipient"]; state: DispatchFormFields }>();
const { form, validators } = props.state;
const catalog = useMessages().outbox;
const t = catalog.dispatch;
const errorId = useId();
const languages = [
  { value: "", label: t.chooseLanguage },
  { value: "de", label: catalog.languages.de },
  { value: "en", label: catalog.languages.en },
  { value: "both", label: t.both },
];
const selected = (values: readonly string[]) => (values.length === 2 ? "both" : (values[0] ?? ""));
const versions = (value: string) => (value === "both" ? ["de", "en"] : value === "" ? [] : [value]);
</script>

<template>
  <form.Field
    v-if="recipient.kind === 'contact'"
    name="recipientConfirmed"
    :validators="validators('recipientConfirmed')"
  >
    <template #default="{ field }">
      <label class="wm:flex wm:items-center wm:gap-2 wm:text-sm">
        <input
          type="checkbox"
          :checked="field.state.value"
          :aria-invalid="field.state.meta.errors[0] ? 'true' : undefined"
          :aria-describedby="field.state.meta.errors[0] ? errorId : undefined"
          data-testid="outbox-dispatch-confirm-recipient"
          @change="field.handleChange(($event.target as HTMLInputElement).checked)"
        />
        {{ t.confirmFor(recipient.label) }}
      </label>
      <p
        v-if="field.state.meta.errors[0]"
        :id="errorId"
        class="wm:text-sm wm:text-error"
        role="alert"
      >
        {{ field.state.meta.errors[0] }}
      </p>
    </template>
  </form.Field>
  <template v-else>
    <form.Field name="recipientLabel" :validators="validators('recipientLabel')">
      <template #default="{ field }">
        <TextField
          :label="t.distribution"
          :value="field.state.value"
          :error="field.state.meta.errors[0] ?? false"
          test-id="outbox-dispatch-recipient"
          required
          @change="field.handleChange"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
    <form.Field name="languages" :validators="validators('languages')">
      <template #default="{ field }">
        <ChoiceField
          :label="t.language"
          :value="selected(field.state.value)"
          :options="languages"
          :error="field.state.meta.errors[0] ?? false"
          test-id="outbox-dispatch-language"
          required
          @change="field.handleChange(versions($event))"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
  </template>
</template>
