<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useMessages, useNavigate } from "../../shell";

defineProps<{ recordId: string; testId: string }>();
const t = useMessages().calendar;
const navigate = useNavigate();
</script>

<template>
  <UButton
    type="button"
    size="sm"
    color="neutral"
    variant="outline"
    :label="t.open"
    :data-testid="testId"
    @click="navigate({ name: 'calendar-export', recordId })"
  />
</template>
