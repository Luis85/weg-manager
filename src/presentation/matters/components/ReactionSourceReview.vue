<script setup lang="ts">
import type { Source } from "../../../application/matters";
import type { UserMessage } from "../../../application/shell";
import { OpenNoteButton } from "../../notes";
import { ErrorNotice, useMessages } from "../../shell";

defineProps<{
  source: Source | undefined;
  changed: boolean;
  pending: boolean;
  message: UserMessage | undefined;
}>();
const t = useMessages().matters.reactions;
</script>

<template>
  <p v-if="changed" role="status" class="wm:text-sm" data-testid="reaction-source-changed">
    {{ t.sourceChanged }}
  </p>
  <div v-if="source" class="wm:flex wm:flex-col wm:gap-2">
    <OpenNoteButton :path="source.path" :name="source.values.subject ?? source.fileName" />
    <p v-if="pending" role="status" class="wm:text-sm wm:text-muted">{{ t.sourceLoading }}</p>
    <ErrorNotice v-if="message" :message="message" />
  </div>
</template>
