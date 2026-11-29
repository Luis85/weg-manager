<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useMessages } from "../../shell";

type CopyPart = "text" | "attachments";
defineProps<{ hasAttachments: boolean; busy: boolean; copied: CopyPart | undefined }>();
const emit = defineEmits<{ copy: [part: CopyPart] }>();
const t = useMessages().outbox;
</script>

<template>
  <div class="wm:flex wm:flex-wrap wm:items-start wm:gap-2">
    <UButton
      type="button"
      size="sm"
      :label="t.copy"
      :aria-disabled="busy ? 'true' : undefined"
      data-testid="outbox-bundle-copy"
      @click="emit('copy', 'text')"
    />
    <UButton
      v-if="hasAttachments"
      type="button"
      size="sm"
      color="neutral"
      variant="outline"
      :label="t.copyAttachments"
      :aria-disabled="busy ? 'true' : undefined"
      data-testid="outbox-bundle-copy-attachments"
      @click="emit('copy', 'attachments')"
    />
  </div>
  <p v-if="copied" role="status" class="wm:text-sm wm:text-success">
    {{ copied === "text" ? t.copied : t.attachmentsCopied }}
  </p>
</template>
