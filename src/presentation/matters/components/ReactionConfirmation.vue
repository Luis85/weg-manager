<script setup lang="ts">
import { useId } from "vue";

defineProps<{ checked: boolean; label: string; error: string | undefined; disabled: boolean }>();
const emit = defineEmits<{ change: [value: boolean]; blur: [] }>();
const errorId = useId();
</script>

<template>
  <div class="wm:flex wm:flex-col wm:gap-1">
    <label class="wm:flex wm:items-center wm:gap-2 wm:text-sm">
      <input
        type="checkbox"
        :checked="checked"
        :disabled="disabled"
        aria-required="true"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="error ? errorId : undefined"
        data-testid="reaction-confirm"
        @change="emit('change', ($event.target as HTMLInputElement).checked)"
        @blur="emit('blur')"
      />
      {{ label }}
    </label>
    <p v-if="error" :id="errorId" class="wm:text-sm wm:text-error">{{ error }}</p>
  </div>
</template>
