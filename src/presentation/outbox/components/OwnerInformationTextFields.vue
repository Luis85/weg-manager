<script setup lang="ts">
import UFormField from "@nuxt/ui/components/FormField.vue";
import UTextarea from "@nuxt/ui/components/Textarea.vue";
import { useMessages } from "../../shell";
import type { OwnerInformationFormFields } from "../use-owner-information-form";

const props = defineProps<{ state: OwnerInformationFormFields }>();
const { form, validators } = props.state;
const t = useMessages().outbox.owner;
const sections = [
  { key: "facts", test: "facts", label: t.facts, language: undefined },
  { key: "deadlines", test: "deadlines", label: t.deadlines, language: undefined },
  { key: "actions", test: "actions", label: t.actions, language: undefined },
  { key: "text_de", test: "body-de", label: t.textDe, language: "de" },
  { key: "text_en", test: "body-en", label: t.textEn, language: "en" },
] as const;
</script>

<template>
  <form.Field
    v-for="area in sections"
    :key="area.key"
    :name="area.key"
    :validators="validators(area.key)"
  >
    <template #default="{ field }">
      <UFormField :label="area.label" :error="field.state.meta.errors[0] ?? false">
        <UTextarea
          class="wm:w-full"
          :rows="3"
          :lang="area.language"
          :model-value="field.state.value"
          :data-testid="`outbox-owner-${area.test}`"
          @update:model-value="(value: string) => field.handleChange(value)"
          @blur="field.handleBlur"
        />
      </UFormField>
    </template>
  </form.Field>
</template>
