<script setup lang="ts">
import type { Source } from "../../../application/matters";
import type { HistoryEntry } from "../../../domain/matters";
import { useMessages } from "../../shell";
import ReactionHistoryDetails from "./ReactionHistoryDetails.vue";

defineProps<{
  day: string;
  text: string;
  meta: string;
  corrected: boolean;
  summary: string;
  reaction: { entry: HistoryEntry; source: Source | undefined } | undefined;
}>();
const t = useMessages().matters.history;
</script>

<template>
  <p :class="corrected ? 'wm:line-through' : ''">
    <span class="wm:font-mono">{{ day }}</span> {{ text }}
    <span v-if="corrected" class="wm:no-underline wm:text-warning" data-testid="history-corrected">
      ({{ t.corrected }})
    </span>
  </p>
  <p class="wm:text-xs wm:text-muted">{{ meta }}</p>
  <p v-if="summary" class="wm:text-xs">{{ summary }}</p>
  <ReactionHistoryDetails v-if="reaction" v-bind="reaction" />
</template>
