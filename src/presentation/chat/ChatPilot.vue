<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useForm } from "@tanstack/vue-form";
import { computed, nextTick, onMounted, onScopeDispose, shallowRef, useTemplateRef } from "vue";
import {
  chatPilotAvailable,
  chatPilotReceipt,
  chatPilotReceiptChanges,
  inspectChatPilot,
  prepareChatPilot,
  runChatPilot,
  type ChatPilotExcerpt,
  type ChatPilotPreview,
} from "../../application/chat";
import type { UserMessage } from "../../application/shell";
import { ErrorNotice, useCommand, useMessages, useQuery, useStream } from "../shell";
import ChatPilotReview from "./ChatPilotReview.vue";
import ChatPilotRun from "./ChatPilotRun.vue";

type Consent = Parameters<typeof runChatPilot>[1];

const { pilot: t, issues } = useMessages().chat;
const available = useQuery(() => chatPilotAvailable);
const check = useQuery(() => inspectChatPilot);
const prepare = useQuery(prepareChatPilot);
const run = useCommand(runChatPilot);
const receipt = useStream(chatPilotReceipt, chatPilotReceiptChanges);
const reviewVersion = shallowRef(0);
const shown = shallowRef<ChatPilotPreview>();
const failure = shallowRef<UserMessage>();
const preflightNotice = shallowRef<string>();
const needsCheck = shallowRef(false);
const root = useTemplateRef<HTMLElement>("root");
let active: AbortController | undefined;

const samples = ["deadline", "response"] as const satisfies readonly ChatPilotExcerpt[];
const checkedState = computed(() =>
  needsCheck.value || check.pending.value ? "unchecked" : (check.value.value ?? "unchecked"),
);
const readiness = computed(() =>
  check.pending.value ? t.checking : t.readiness[checkedState.value],
);
const reviewed = computed(() => receipt.value?.preview ?? shown.value);
const busy = computed(() => run.pending.value || receipt.value !== undefined);
const ready = computed(() => !busy.value && checkedState.value === "eligible");
const message = computed(() => failure.value ?? prepare.message.value ?? check.message.value);

const invalidate = () => {
  shown.value = undefined;
  reviewVersion.value += 1;
};

const focus = async (control: string) => {
  await nextTick();
  root.value?.querySelector<HTMLElement>(`[data-testid="${control}"]`)?.focus();
};

const inspect = () => {
  if (check.pending.value || busy.value) return;
  failure.value = undefined;
  preflightNotice.value = undefined;
  needsCheck.value = false;
  reviewVersion.value += 1;
  void check.run();
};

const form = useForm({
  defaultValues: { deadline: false, response: false },
  onSubmit: async ({ value }) => {
    if (busy.value) return;
    invalidate();
    const version = reviewVersion.value;
    const result = await prepare.run(samples.filter((id) => value[id]));
    if (result._tag !== "success" || version !== reviewVersion.value) return;
    shown.value = result.value;
    await focus("chat-pilot-preview");
  },
});
const hasSelection = form.useStore((state) => samples.some((id) => state.values[id]));

const finish = async (result: Awaited<ReturnType<typeof run.run>>) => {
  if (result._tag === "success" && result.value.attempted) {
    await focus("chat-pilot-result");
    return;
  }
  failure.value = result._tag === "failure" ? result.message : undefined;
  if (result._tag === "success") {
    preflightNotice.value =
      result.value.status === "cancelled"
        ? t.checkStopped
        : issues[result.value.issue ?? "unavailable"];
  }
  needsCheck.value = true;
  reviewVersion.value += 1;
  await focus("chat-pilot-inspect");
};

const send = async (consent: Consent) => {
  const preview = shown.value;
  if (!preview || !ready.value) return;
  const controller = new AbortController();
  active = controller;
  const pending = run.run(preview, consent, controller.signal, () => undefined);
  await focus("chat-pilot-stop");
  const result = await pending;
  if (active !== controller) return;
  active = undefined;
  await finish(result);
};

const stop = () => active?.abort();

onMounted(() => void available.run());
onScopeDispose(() => {
  stop();
  active = undefined;
});
</script>

<template>
  <section
    v-if="available.value.value"
    ref="root"
    :aria-label="t.title"
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-3 wm:rounded-md wm:border wm:border-default wm:p-3"
    data-testid="chat-pilot"
  >
    <h3 class="wm:text-base wm:font-semibold">{{ t.title }}</h3>
    <p class="wm:text-sm">{{ t.intro }}</p>
    <div class="wm:flex wm:flex-wrap wm:items-center wm:gap-2">
      <UButton
        type="button"
        variant="outline"
        :label="t.inspect"
        :aria-disabled="check.pending.value || busy"
        data-testid="chat-pilot-inspect"
        @click="inspect"
      />
      <p role="status" class="wm:text-sm" data-testid="chat-pilot-readiness">{{ readiness }}</p>
    </div>
    <form @submit.prevent="form.handleSubmit()">
      <fieldset :disabled="busy" class="wm:flex wm:min-w-0 wm:flex-col wm:items-start wm:gap-2">
        <legend class="wm:text-sm wm:font-medium">{{ t.selection }}</legend>
        <form.Field v-for="id in samples" :key="id" :name="id">
          <template #default="{ field }">
            <label class="wm:flex wm:min-h-8 wm:items-center wm:gap-2">
              <input
                type="checkbox"
                :checked="field.state.value"
                :data-testid="`chat-pilot-excerpt-${id}`"
                @change="
                  field.handleChange(($event.target as HTMLInputElement).checked);
                  invalidate();
                "
              />
              <span>{{ t.samples[id].title }}</span>
            </label>
          </template>
        </form.Field>
        <UButton
          type="submit"
          variant="outline"
          :label="t.review"
          :disabled="!hasSelection"
          data-testid="chat-pilot-review"
        />
      </fieldset>
    </form>
    <ChatPilotReview
      :key="reviewVersion"
      :preview="reviewed"
      :ready="ready"
      :finished="receipt !== undefined"
      @launch="send"
    />
    <ErrorNotice v-if="message" :message="message" />
    <p v-if="preflightNotice" role="status" class="wm:text-sm">{{ preflightNotice }}</p>
    <ChatPilotRun :receipt="receipt" :pending="run.pending.value" @stop="stop" />
  </section>
</template>
