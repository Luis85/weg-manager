<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import type { SetupRow } from "../../../application/communities";
import { useMessages } from "../../shell";
import SetupRows from "./SetupRows.vue";

defineProps<{
  rows: readonly SetupRow[];
  created: ReadonlySet<number>;
  remaining: number;
  folder: string;
  pending: boolean;
  creating: boolean;
  attention: ReadonlySet<number>;
}>();
const emit = defineEmits<{ edit: [row: SetupRow]; back: []; confirm: [] }>();
const t = useMessages().communities.setup;
</script>

<template>
  <section class="wm:flex wm:flex-col wm:gap-4">
    <SetupRows
      :rows="rows"
      :created="created"
      :attention="attention"
      :pending="pending"
      :can-remove="false"
      @edit="emit('edit', $event)"
    />
    <div class="wm:flex wm:flex-col wm:gap-1 wm:text-sm">
      <p data-testid="setup-folder">{{ t.location(folder) }}</p>
      <p class="wm:text-muted">{{ t.beforeWrite }}</p>
    </div>
    <p v-if="creating" role="status" class="wm:text-sm">{{ t.creating }}</p>
    <div class="wm:flex wm:flex-wrap wm:justify-between wm:gap-2">
      <UButton
        type="button"
        color="neutral"
        variant="outline"
        :label="t.back"
        :aria-disabled="pending ? 'true' : undefined"
        data-testid="setup-back"
        @click="!pending && emit('back')"
      />
      <UButton
        type="button"
        :label="remaining > 0 ? t.create(remaining) : t.overview"
        :aria-disabled="pending || attention.size > 0 ? 'true' : undefined"
        data-testid="setup-confirm"
        @click="!pending && attention.size === 0 && emit('confirm')"
      />
    </div>
  </section>
</template>
