<script setup lang="ts">
import type { MessageBundlePreview } from "../../../application/outbox";
import { useMessages } from "../../shell";

defineProps<{ reason: MessageBundlePreview["attachments"][number]["disclosure"] }>();
const t = useMessages().outbox;
</script>

<template>
  <span v-if="reason" class="wm:text-xs wm:text-warning" data-testid="outbox-attachment-disclosure">
    {{ t.disclosureReasons[reason] }}
  </span>
</template>
