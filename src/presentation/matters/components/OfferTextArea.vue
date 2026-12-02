<script setup lang="ts">
import UFormField from "@nuxt/ui/components/FormField.vue";
import UTextarea from "@nuxt/ui/components/Textarea.vue";

defineProps<{
  label: string;
  value: string;
  error: string | false;
  testId: string;
  required?: boolean;
  readOnly?: boolean;
}>();
const emit = defineEmits<{ change: [value: string]; blur: [] }>();
</script>

<template>
  <UFormField :label="label" :error="error">
    <UTextarea
      :model-value="value"
      :rows="3"
      :readonly="readOnly"
      class="wm:w-full"
      :aria-required="required ? 'true' : undefined"
      :data-testid="testId"
      @update:model-value="emit('change', $event)"
      @blur="emit('blur')"
    />
  </UFormField>
</template>
