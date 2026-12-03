<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import type { Route } from "../../../application/routes";
import { useNavigate } from "../navigation";

defineProps<{
  title: string;
  description: string;
  label: string;
  testId: string;
  route: Route;
}>();
const navigate = useNavigate();
</script>

<template>
  <section class="wm:flex wm:flex-col wm:items-start wm:gap-1">
    <h3 class="wm:text-base wm:font-semibold">{{ title }}</h3>
    <p class="wm:text-sm">{{ description }}</p>
    <UButton
      type="button"
      size="sm"
      color="neutral"
      variant="outline"
      :label="label"
      :data-testid="testId"
      @click="navigate(route)"
    />
  </section>
</template>
