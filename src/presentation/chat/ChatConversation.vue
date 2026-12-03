<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import {
  computed,
  nextTick,
  onActivated,
  onDeactivated,
  onScopeDispose,
  shallowRef,
  useTemplateRef,
} from "vue";
import {
  chatContextOptions,
  chatRuntimeStatus,
  prepareChatPrompt,
  runChat,
  saveChatConversation,
  type ChatPreview,
  type ChatTurn,
} from "../../application/chat";
import type { UserMessage } from "../../application/shell";
import { CHAT_MAX_HISTORY } from "../../domain/chat";
import { ErrorNotice, useCommand, useMessages, useQuery } from "../shell";
import ChatEditor from "./ChatEditor.vue";
import ChatHistory from "./ChatHistory.vue";
import ChatReview from "./ChatReview.vue";
import ChatSaveControls from "./ChatSaveControls.vue";

const props = defineProps<{ communityId: string }>();
const t = useMessages().chat;
const context = useQuery(chatContextOptions);
const runtime = useQuery(() => chatRuntimeStatus);
const prepare = useQuery(prepareChatPrompt);
const run = useCommand(runChat);
const save = useCommand(saveChatConversation);
const turns = shallowRef<readonly ChatTurn[]>([]);
const shown = shallowRef<ChatPreview>();
const issue = shallowRef<UserMessage>();
const partial = shallowRef("");
const savedCount = shallowRef<number>();
const root = useTemplateRef<HTMLElement>("root");
const editor = useTemplateRef<{ focusPrompt(): void; clearPrompt(): void; reset(): void }>(
  "editor",
);
const review = useTemplateRef<{ focus(): void }>("review");
const canSend = computed(() => runtime.value.value === "subscription");
const full = computed(() => turns.value.length >= CHAT_MAX_HISTORY);
const busy = computed(() => run.pending.value || save.pending.value);
const message = computed(() => issue.value ?? context.message.value ?? runtime.message.value);
const saved = computed(() => savedCount.value === turns.value.length);
let revision = 0;
let active: AbortController | undefined;
let visible = false;

const invalidate = () => {
  revision += 1;
  shown.value = undefined;
  issue.value = undefined;
};
const closeReview = () => {
  invalidate();
  editor.value?.focusPrompt();
};

const reviewDraft = async (value: { prompt: string; contextIds: string[] }) => {
  invalidate();
  const started = revision;
  const result = await prepare.run({
    ...value,
    communityId: props.communityId,
    history: turns.value,
  });
  if (started !== revision) return;
  if (result._tag === "failure") issue.value = result.message;
  if (result._tag !== "success") return;
  shown.value = result.value;
  await nextTick();
  review.value?.focus();
};

const stop = () => active?.abort();
const send = async () => {
  const current = shown.value;
  if (current === undefined || !canSend.value || busy.value) return;
  const controller = new AbortController();
  active = controller;
  partial.value = "";
  invalidate();
  const reply = run.run(current, controller.signal, (answer) => {
    if (active === controller) partial.value = answer;
  });
  await nextTick();
  root.value?.querySelector<HTMLElement>("[data-testid=chat-stop]")?.focus();
  const outcome = await reply;
  if (active !== controller) return;
  active = undefined;
  partial.value = "";
  if (outcome._tag === "failure") issue.value = outcome.message;
  if (outcome._tag === "success") {
    turns.value = [...turns.value, outcome.value];
    if (outcome.value.status === "completed") editor.value?.clearPrompt();
  }
  if (visible) editor.value?.focusPrompt();
};

const saveTurns = async () => {
  if (turns.value.length === 0 || busy.value || saved.value) return;
  issue.value = undefined;
  const outcome = await save.run({ communityId: props.communityId, turns: turns.value });
  if (outcome._tag === "failure") issue.value = outcome.message;
  if (outcome._tag === "success") savedCount.value = turns.value.length;
};

const reset = () => {
  invalidate();
  turns.value = [];
  savedCount.value = undefined;
  editor.value?.reset();
  void nextTick(() => editor.value?.focusPrompt());
};

onActivated(() => {
  visible = true;
  void context.run(props.communityId);
  void runtime.run();
});
onDeactivated(() => {
  visible = false;
  invalidate();
  stop();
});
onScopeDispose(() => {
  stop();
  active = undefined;
});
</script>

<template>
  <div ref="root" class="wm:flex wm:min-w-0 wm:flex-col wm:gap-4">
    <p v-if="runtime.value.value" role="status" data-testid="chat-runtime">
      {{ canSend ? t.subscription : t.unavailable }}
    </p>
    <ErrorNotice v-if="message" :message="message" />
    <section v-if="turns.length" :aria-label="t.history" data-testid="chat-history">
      <h3 class="wm:text-base wm:font-semibold">{{ t.history }}</h3>
      <ChatHistory :turns="turns" />
      <ChatSaveControls :pending="busy" :saved="saved" @save="saveTurns" @reset="reset" />
    </section>
    <section v-if="run.pending.value">
      <p role="status">{{ t.running }}</p>
      <p class="wm:whitespace-pre-wrap wm:wrap-anywhere" data-testid="chat-partial">
        {{ partial }}
      </p>
      <UButton
        type="button"
        variant="outline"
        :label="t.stop"
        data-testid="chat-stop"
        @click="stop"
      />
    </section>
    <p v-if="full">{{ t.full }}</p>
    <ChatEditor
      ref="editor"
      :choices="context.value.value"
      :pending="busy"
      :full="full"
      @edit="invalidate"
      @review="reviewDraft"
    />
    <ChatReview
      v-if="shown"
      ref="review"
      :preview="shown"
      :can-send="canSend"
      @close="closeReview"
      @send="send"
    />
  </div>
</template>
