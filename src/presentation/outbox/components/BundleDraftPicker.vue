<script setup lang="ts">
import { useId } from "vue";
import { useMessages } from "../../shell";
import type { DraftGroup } from "../group";

const props = defineProps<{
  drafts: DraftGroup["drafts"];
  selected: readonly string[];
  error: string | false;
}>();
const emit = defineEmits<{ change: [ids: string[]] }>();
const t = useMessages().outbox;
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
    class="wm:flex wm:flex-col wm:gap-2"
    :aria-invalid="error ? 'true' : undefined"
    :aria-describedby="error ? errorId : undefined"
  >
    <legend class="wm:text-sm wm:font-semibold">{{ t.drafts }}</legend>
    <label
      v-for="draft in drafts"
      :key="draft.id"
      class="wm:flex wm:items-center wm:gap-2 wm:text-sm"
    >
      <input
        type="checkbox"
        :value="draft.id"
        :checked="selected.includes(draft.id)"
        data-testid="outbox-draft-choice"
        @change="toggle(draft.id, $event)"
      />
      {{ draft.title }}
    </label>
    <p v-if="error" :id="errorId" class="wm:text-sm wm:text-error" role="alert">{{ error }}</p>
  </fieldset>
</template>
