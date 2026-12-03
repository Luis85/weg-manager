<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed } from "vue";
import { inspectChatRuntime } from "../../application/chat";
import { useMessages, useQuery } from "../shell";

const t = useMessages().chat.runtimeCheck;
const check = useQuery(() => inspectChatRuntime);
const report = computed(() => check.value.value);
</script>

<template>
  <section :aria-label="t.title" class="wm:flex wm:flex-col wm:items-start wm:gap-1">
    <h3 class="wm:text-base wm:font-semibold">{{ t.title }}</h3>
    <p class="wm:text-sm wm:text-muted" data-testid="chat-runtime-billing">{{ t.billing }}</p>
    <UButton
      type="button"
      size="sm"
      color="neutral"
      variant="outline"
      :label="t.check"
      :disabled="check.pending.value"
      data-testid="chat-runtime-check-button"
      @click="check.run()"
    />
    <div
      role="status"
      aria-atomic="true"
      class="wm:text-sm"
      data-testid="chat-runtime-check-status"
    >
      <p v-if="check.pending.value">{{ t.pending }}</p>
      <div v-else-if="report" data-testid="chat-runtime-check-result">
        <template v-if="report.state === 'found'">
          <p>{{ t.version(report.version) }}</p>
          <p>{{ t.auth[report.auth] }}</p>
        </template>
        <p v-else>{{ t.states[report.state] }}</p>
      </div>
    </div>
  </section>
</template>
