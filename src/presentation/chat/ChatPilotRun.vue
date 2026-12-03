<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed } from "vue";
import type { ChatPilotReceipt } from "../../application/chat";
import { useMessages } from "../shell";

const props = defineProps<{ receipt: ChatPilotReceipt | undefined; pending: boolean }>();
const emit = defineEmits<{ stop: [] }>();
const { pilot: t, stop: stopLabel, issues, transcript, prompt } = useMessages().chat;

const answer = computed(() => {
  const reply = props.receipt;
  if (!reply || reply.status === "running") return undefined;
  return { ...reply, status: reply.status };
});
const waiting = computed(
  () => (props.pending || props.receipt?.status === "running") && answer.value === undefined,
);

const literal = (text: string) => text.replace(/\r\n?/gu, "\n").replace(/^/gmu, "    ");
const download = computed(() => {
  const reply = answer.value;
  if (!reply) return undefined;
  const { preview } = reply;
  const body = [
    `# ${t.title}`,
    `## ${prompt}\n\n${literal(preview.prompt)}`,
    `## ${t.selection}\n\n${preview.context.map(({ text }) => literal(text)).join("\n")}`,
    `## ${t.result} · ${transcript.status[reply.status]}\n\n${literal(reply.answer)}`,
  ].join("\n\n");
  const wellFormed = body.replace(/[\uD800-\uDFFF]/gu, "\uFFFD");
  return `data:text/markdown;charset=utf-8,${encodeURIComponent(wellFormed)}`;
});
</script>

<template>
  <section v-if="waiting" class="wm:flex wm:min-w-0 wm:flex-col wm:items-start wm:gap-2">
    <p role="status">{{ receipt ? t.running : t.checking }}</p>
    <p class="wm:whitespace-pre-wrap wm:wrap-anywhere" data-testid="chat-pilot-partial">
      {{ receipt?.answer }}
    </p>
    <UButton
      v-if="pending"
      type="button"
      variant="outline"
      :label="stopLabel"
      data-testid="chat-pilot-stop"
      @click="emit('stop')"
    />
  </section>
  <section v-if="answer" tabindex="-1" data-testid="chat-pilot-result">
    <h4 class="wm:text-base wm:font-semibold">{{ t.result }}</h4>
    <p role="status" class="wm:text-sm">{{ transcript.status[answer.status] }}</p>
    <p class="wm:whitespace-pre-wrap wm:wrap-anywhere">{{ answer.answer }}</p>
    <p v-if="answer.issue" class="wm:text-sm">{{ issues[answer.issue] }}</p>
    <p class="wm:text-sm wm:text-muted">{{ t.retained }}</p>
  </section>
  <a
    v-if="download"
    :href="download"
    download="weg-manager-ki-test.md"
    data-testid="chat-pilot-download"
  >
    {{ t.download }}
  </a>
</template>
