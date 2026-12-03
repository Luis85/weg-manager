<script setup lang="ts">
import { useId } from "vue";

const props = defineProps<{
  items: readonly { readonly id: string; readonly title: string; readonly detail?: string }[];
  selected: readonly string[];
  label: string;
  testId: string;
  error: string | false;
  locked?: string;
}>();
const emit = defineEmits<{ change: [ids: string[]] }>();
const errorId = useId();
const toggle = (id: string, event: Event) => {
  const checked = (event.target as HTMLInputElement).checked;
  emit(
    "change",
    checked ? [...props.selected, id] : props.selected.filter((value) => value !== id),
  );
};
</script>

<template>
  <fieldset
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-2"
    :aria-invalid="error ? 'true' : undefined"
    :aria-describedby="error ? errorId : undefined"
  >
    <legend class="wm:text-sm wm:font-semibold">{{ label }}</legend>
    <label
      v-for="item in items"
      :key="item.id"
      class="wm:flex wm:items-center wm:gap-2 wm:text-sm wm:@max-[480px]:min-h-[44px]"
    >
      <input
        type="checkbox"
        class="wm:shrink-0"
        :value="item.id"
        :checked="selected.includes(item.id)"
        :disabled="item.id === locked"
        :data-testid="testId"
        @change="toggle(item.id, $event)"
      />
      <span class="wm:min-w-0 wm:wrap-anywhere">
        {{ item.title }}
        <span v-if="item.detail" class="wm:block wm:whitespace-pre-wrap wm:text-xs wm:text-muted">
          {{ item.detail }}
        </span>
      </span>
    </label>
    <p v-if="error" :id="errorId" class="wm:text-sm wm:text-error" role="alert">{{ error }}</p>
  </fieldset>
</template>
