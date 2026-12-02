<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useMessages, useNavigate } from "../../shell";

defineProps<{ broken: boolean; existing: boolean; hasIndexedIssues: boolean }>();
const emit = defineEmits<{ continue: [] }>();
const navigate = useNavigate();
const t = useMessages().communities.setup;
</script>

<template>
  <div
    v-if="broken"
    class="wm:flex wm:flex-col wm:items-start wm:gap-2 wm:rounded-md wm:border wm:border-default wm:p-3"
    data-testid="setup-damaged"
  >
    <p role="status" class="wm:text-sm">{{ t.broken }}</p>
    <div class="wm:flex wm:flex-wrap wm:gap-2">
      <UButton
        type="button"
        size="sm"
        color="neutral"
        variant="outline"
        :label="t.openIssues"
        data-testid="setup-data-issues"
        @click="navigate({ name: 'settings', section: 'data-issues' })"
      />
      <UButton
        v-if="hasIndexedIssues"
        type="button"
        size="sm"
        color="neutral"
        variant="outline"
        :label="t.openCommunities"
        data-testid="setup-communities"
        @click="navigate({ name: 'settings', section: 'communities' })"
      />
    </div>
  </div>
  <div
    v-if="existing"
    class="wm:flex wm:flex-col wm:items-start wm:gap-2 wm:rounded-md wm:border wm:border-default wm:p-3"
    data-testid="setup-existing"
  >
    <p role="status" class="wm:text-sm">{{ t.existing }}</p>
    <div class="wm:flex wm:flex-wrap wm:gap-2">
      <UButton
        type="button"
        size="sm"
        color="neutral"
        variant="outline"
        :label="t.overview"
        @click="navigate({ name: 'overview' })"
      />
      <UButton type="button" size="sm" :label="t.continueSetup" @click="emit('continue')" />
    </div>
  </div>
</template>
