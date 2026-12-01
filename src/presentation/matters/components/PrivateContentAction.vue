<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed } from "vue";
import { useMessages } from "../../shell";
import type { RetentionIntent, RetentionTarget } from "../private-content";

const props = defineProps<{ target: RetentionTarget }>();
const emit = defineEmits<{ review: [intent: RetentionIntent] }>();
const t = useMessages().matters.privateContent;
const triggerId = computed(
  () =>
    `${props.target.kind === "original" ? "source-original" : props.target.kind}-retention-open`,
);
const open = (event: MouseEvent) => {
  emit("review", { target: props.target, opener: event.currentTarget as HTMLElement });
};
</script>

<template>
  <UButton
    type="button"
    size="xs"
    color="neutral"
    variant="outline"
    :label="t.open[target.kind]"
    :data-testid="triggerId"
    @click="open"
  />
</template>
