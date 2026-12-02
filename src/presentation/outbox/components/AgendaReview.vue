<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useMessages } from "../../shell";

defineProps<{ text: string; savedPath?: string | undefined; pending: boolean }>();
const emit = defineEmits<{ save: [] }>();
const t = useMessages().outbox.agenda;
</script>

<template>
  <section class="wm:flex wm:min-w-0 wm:flex-col wm:gap-3">
    <h3 class="wm:text-base wm:font-semibold">{{ t.previewText }}</h3>
    <pre class="wm:min-w-0 wm:whitespace-pre-wrap wm:wrap-anywhere" data-testid="agenda-preview">{{
      text
    }}</pre>
    <UButton
      v-if="!savedPath"
      type="button"
      class="wm:self-start"
      :label="t.save"
      :aria-disabled="pending"
      data-testid="agenda-save"
      @click="emit('save')"
    />
    <p v-else role="status" class="wm:text-sm wm:wrap-anywhere" data-testid="agenda-saved">
      {{ t.saved }} {{ savedPath }}
    </p>
  </section>
</template>
