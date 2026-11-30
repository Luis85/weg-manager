<script setup lang="ts">
import { computed } from "vue";
import { useMessages } from "../../shell";

const props = defineProps<{ count: unknown }>();
const t = useMessages().outbox;
const removed = computed(() =>
  typeof props.count === "number" && Number.isSafeInteger(props.count) && props.count > 0
    ? props.count
    : 0,
);
</script>

<template>
  <p v-if="removed > 0" class="wm:text-sm wm:text-muted" data-testid="removed-attachments">
    {{ t.removedAttachments(removed) }}
  </p>
</template>
