<script setup lang="ts">
import type { SetupRow as CommunityRow } from "../../../application/communities";
import SetupRow from "./SetupRow.vue";

defineProps<{
  rows: readonly CommunityRow[];
  created: ReadonlySet<number>;
  attention?: ReadonlySet<number>;
  canRemove: boolean;
  pending: boolean;
}>();
const emit = defineEmits<{ edit: [row: CommunityRow]; remove: [row: CommunityRow] }>();
</script>

<template>
  <ul class="wm:flex wm:flex-col wm:gap-2">
    <SetupRow
      v-for="row in rows"
      :key="row.key"
      :row="row"
      :created="created.has(row.key)"
      :attention="attention?.has(row.key) === true"
      :can-remove="canRemove"
      :pending="pending"
      @edit="emit('edit', row)"
      @remove="emit('remove', row)"
    />
  </ul>
</template>
