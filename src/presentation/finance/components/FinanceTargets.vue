<script setup lang="ts">
import { useMessages } from "../../shell";
import type { Draft, Option } from "../form-fields";
defineProps<{ targets: readonly Option[]; values: Draft; pending: boolean }>();
const emit = defineEmits<{ change: [key: string, value: string] }>();
const t = useMessages().finance;
const change = (key: string, event: Event) =>
  emit("change", key, (event.target as HTMLInputElement).checked ? "on" : "");
</script>
<template>
  <details class="wm:text-sm">
    <summary>{{ t.collectiveTargets }}</summary>
    <p class="wm:mt-2 wm:text-muted">{{ t.collectiveHint }}</p>
    <label
      v-for="target in targets"
      :key="target.value"
      class="wm:mt-2 wm:flex wm:items-center wm:gap-2"
    >
      <input
        type="checkbox"
        :value="target.value"
        :checked="values[target.value] === 'on'"
        :aria-disabled="pending"
        data-testid="finance-collective-target"
        @click="pending && $event.preventDefault()"
        @change="change(target.value, $event)"
      />
      {{ target.label }}
    </label>
  </details>
</template>
