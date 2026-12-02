<script setup lang="ts">
import UFormField from "@nuxt/ui/components/FormField.vue";
import UTextarea from "@nuxt/ui/components/Textarea.vue";

defineProps<{
  label: string;
  value: string;
  error?: string | false;
  testId: string;
}>();
const emit = defineEmits<{ change: [value: string]; blur: [] }>();
</script>

<template>
  <UFormField :label="label" :error="error ?? false">
    <UTextarea
      :model-value="value"
      :rows="3"
      class="wm:w-full"
      aria-required="true"
      :data-testid="testId"
      @update:model-value="emit('change', $event)"
      @blur="emit('blur')"
    />
  </UFormField>
</template>
