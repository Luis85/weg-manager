<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import type { SetupRow } from "../../../application/communities";
import { useMessages } from "../../shell";
import CommunityBadge from "./CommunityBadge.vue";

defineProps<{
  row: SetupRow;
  created: boolean;
  attention: boolean;
  canRemove: boolean;
  pending: boolean;
}>();
const emit = defineEmits<{ edit: []; remove: [] }>();
const t = useMessages().communities;
</script>

<template>
  <li
    class="wm:flex wm:flex-wrap wm:items-center wm:justify-between wm:gap-2 wm:rounded-md wm:border wm:border-default wm:p-3"
    data-testid="setup-review-row"
  >
    <div class="wm:flex wm:min-w-0 wm:items-center wm:gap-2">
      <span data-testid="setup-review-code">
        <CommunityBadge :short-code="row.input.short_code" :color="row.input.color" />
      </span>
      <div class="wm:min-w-0">
        <p class="wm:text-sm wm:font-medium wm:wrap-anywhere">{{ row.input.name }}</p>
        <p class="wm:text-xs wm:text-muted wm:wrap-anywhere">
          {{ t.screen.summary(row.input.kind, row.input.unit_label) }}
        </p>
        <p v-if="attention" class="wm:text-xs wm:text-warning">{{ t.setup.needsReview }}</p>
      </div>
    </div>
    <p v-if="created" class="wm:text-sm wm:text-success" data-testid="setup-created">
      {{ t.setup.created }}
    </p>
    <div v-else class="wm:flex wm:flex-wrap wm:gap-1">
      <UButton
        type="button"
        size="sm"
        color="neutral"
        variant="outline"
        :label="t.setup.edit"
        :aria-label="t.setup.editLabel(row.input.name)"
        :aria-disabled="pending ? 'true' : undefined"
        data-testid="setup-change"
        @click="!pending && emit('edit')"
      />
      <UButton
        v-if="canRemove"
        type="button"
        size="sm"
        color="neutral"
        variant="ghost"
        :label="t.setup.remove"
        :aria-label="t.setup.removeLabel(row.input.name)"
        :aria-disabled="pending ? 'true' : undefined"
        data-testid="setup-remove"
        @click="!pending && emit('remove')"
      />
    </div>
  </li>
</template>
