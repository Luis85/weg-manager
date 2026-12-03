<script setup lang="ts">
import type { ChatTurn } from "../../application/chat";
import { useMessages } from "../shell";

defineProps<{ turns: readonly ChatTurn[]; preview?: boolean }>();
const t = useMessages().chat;
</script>

<template>
  <ol class="wm:flex wm:flex-col wm:gap-3">
    <li
      v-for="(turn, index) in turns"
      :key="index"
      class="wm:flex wm:min-w-0 wm:flex-col wm:gap-1"
      data-testid="chat-turn"
    >
      <p class="wm:text-sm wm:font-medium">{{ t.transcript.prompt }}</p>
      <p class="wm:whitespace-pre-wrap wm:wrap-anywhere">{{ turn.prompt }}</p>
      <p class="wm:text-sm wm:font-medium">
        {{ t.transcript.answer
        }}<template v-if="!preview"> · {{ t.transcript.status[turn.status] }}</template>
      </p>
      <p class="wm:whitespace-pre-wrap wm:wrap-anywhere">{{ turn.answer }}</p>
      <p v-if="turn.issue && !preview" role="status" class="wm:text-sm">
        {{ t.issues[turn.issue] }}
      </p>
    </li>
  </ol>
</template>
