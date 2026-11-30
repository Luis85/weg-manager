<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import type { UserMessage } from "../../../application/shell";
import { ErrorNotice, useMessages } from "../../shell";

defineProps<{
  label: string;
  testId: string;
  pending: boolean;
  message: UserMessage | undefined;
}>();
const emit = defineEmits<{ cancel: [] }>();
/** Action controls shared by the forms that record a weekly decision. */
const t = useMessages().week.decisionCard;
</script>

<template>
  <ErrorNotice v-if="message" :message="message" />
  <div class="wm:flex wm:flex-wrap wm:items-center wm:gap-2">
    <UButton
      type="button"
      size="sm"
      color="neutral"
      variant="outline"
      :label="t.cancel"
      @click="emit('cancel')"
    />
    <UButton
      type="submit"
      size="sm"
      :label="label"
      :aria-disabled="pending ? 'true' : undefined"
      :data-testid="testId"
    />
  </div>
</template>
