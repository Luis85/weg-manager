<script setup lang="ts">
import { useId } from "vue";

/**
 * One choice of a record form as a native `select` (Obsidian styles it, every screen reader
 * knows it): label, options and its issue (`error`), which the select names.
 */
const props = defineProps<{
  label: string;
  value: string;
  options: readonly { readonly value: string; readonly label: string }[];
  error: string | false;
  testId: string;
  required?: boolean;
  disabled?: boolean;
  blocked?: boolean;
  autofocus?: boolean;
}>();
const emit = defineEmits<{ change: [value: string]; blur: [] }>();
const id = useId();
const errorId = useId();
const change = (event: Event) => {
  const select = event.target as HTMLSelectElement;
  if (props.blocked) {
    select.value = props.value;
    return;
  }
  emit("change", select.value);
};
</script>

<template>
  <div class="wm:flex wm:flex-col wm:gap-1">
    <label :for="id" class="wm:text-sm wm:font-medium">{{ label }}</label>
    <select
      :id="id"
      class="dropdown wm:w-full"
      :value="value"
      :aria-invalid="error ? 'true' : undefined"
      :aria-required="required ? 'true' : undefined"
      :aria-disabled="blocked ? 'true' : undefined"
      :disabled="disabled"
      :aria-describedby="error ? errorId : undefined"
      :data-autofocus="autofocus ? '' : undefined"
      :data-testid="testId"
      @change="change"
      @blur="emit('blur')"
    >
      <option v-for="option in options" :key="option.value" :value="option.value">
        {{ option.label }}
      </option>
    </select>
    <p v-if="error" :id="errorId" class="wm:text-sm wm:text-error">{{ error }}</p>
  </div>
</template>
