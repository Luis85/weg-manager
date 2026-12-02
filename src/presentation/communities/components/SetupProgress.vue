<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useMessages } from "../../shell";

defineProps<{ reviewing: boolean; blocked: boolean }>();
const emit = defineEmits<{ back: [] }>();
const t = useMessages().communities.setup;
</script>

<template>
  <nav :aria-label="t.progress">
    <ol class="wm:flex wm:flex-wrap wm:items-center wm:gap-3 wm:text-sm">
      <li>
        <UButton
          v-if="reviewing"
          type="button"
          color="neutral"
          variant="link"
          :label="t.entryStep"
          :aria-disabled="blocked ? 'true' : undefined"
          @click="!blocked && emit('back')"
        />
        <span v-else aria-current="step" class="wm:font-semibold">{{ t.entryStep }}</span>
      </li>
      <li :aria-current="reviewing ? 'step' : undefined">{{ t.reviewStep }}</li>
    </ol>
  </nav>
</template>
