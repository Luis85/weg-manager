<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import type { UserMessage } from "../../../application/shell";
import { ErrorNotice, useMessages } from "../../shell";

defineProps<{
  body: string | undefined;
  loading: boolean;
  message: UserMessage | undefined;
  saving: boolean;
}>();
const emit = defineEmits<{ confirm: []; cancel: [] }>();
const t = useMessages().overview.coverage;
</script>

<template>
  <div
    class="wm:flex wm:w-full wm:flex-col wm:gap-2 wm:rounded-md wm:border wm:border-default wm:p-3"
  >
    <ErrorNotice v-if="message" :message="message" />
    <p v-if="loading" role="status" class="wm:text-sm wm:text-muted">{{ t.reviewLoading }}</p>
    <div v-if="body !== undefined">
      <h5 class="wm:text-sm wm:font-medium">{{ t.preview }}</h5>
      <p
        class="wm:text-sm wm:whitespace-pre-wrap wm:wrap-anywhere"
        data-testid="overview-portal-preview"
      >
        {{ body.trim() === "" ? t.noText : body }}
      </p>
    </div>
    <div class="wm:flex wm:flex-wrap wm:gap-2">
      <UButton
        v-if="body !== undefined"
        type="button"
        size="sm"
        :label="t.confirmPortal"
        :aria-disabled="saving ? 'true' : undefined"
        data-testid="overview-portal-confirm"
        @click="emit('confirm')"
      />
      <UButton
        type="button"
        color="neutral"
        variant="outline"
        size="sm"
        :label="t.cancelPortal"
        :aria-disabled="saving ? 'true' : undefined"
        @click="emit('cancel')"
      />
    </div>
  </div>
</template>
