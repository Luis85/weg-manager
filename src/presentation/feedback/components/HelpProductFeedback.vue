<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { PRODUCT_FEEDBACK } from "../../../application/feedback";
import { useMessages, useNavigate } from "../../shell";

const t = useMessages().feedback;
const navigate = useNavigate();
</script>

<template>
  <section class="wm:flex wm:flex-col wm:items-start wm:gap-1">
    <h3 class="wm:text-base wm:font-semibold">{{ t.title }}</h3>
    <p class="wm:text-sm">{{ t.help }}</p>
    <UButton
      type="button"
      size="sm"
      color="neutral"
      variant="outline"
      :label="t.open"
      data-testid="help-open-product-feedback"
      @click="navigate(PRODUCT_FEEDBACK)"
    />
  </section>
</template>
