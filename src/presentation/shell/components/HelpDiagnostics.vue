<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { nextTick, shallowRef, useTemplateRef } from "vue";
import {
  buildDiagnostics,
  copyDiagnosticsText,
  type UserMessage,
} from "../../../application/shell";
import { useCommand, useMessages, useQuery } from "../runtime/use-runtime";
import ErrorNotice from "./ErrorNotice.vue";

const t = useMessages().shell.help.diagnostics;
const preview = useQuery(() => buildDiagnostics);
const clipboard = useCommand(copyDiagnosticsText);
const report = preview.value;
const reportElement = useTemplateRef<HTMLElement>("report");
const status = shallowRef<"copied" | UserMessage>();

const inspect = async () => {
  if (clipboard.pending.value) return;
  status.value = undefined;
  if ((await preview.run())._tag !== "success") return;
  await nextTick();
  reportElement.value?.focus();
};

const copy = async () => {
  const reviewed = report.value;
  if (reviewed === undefined || clipboard.pending.value) return;
  status.value = undefined;
  const outcome = await clipboard.run(reviewed);
  if (outcome._tag === "success") status.value = "copied";
  if (outcome._tag === "failure") status.value = outcome.message;
};
</script>

<template>
  <section class="wm:flex wm:flex-col wm:items-start wm:gap-2">
    <h3 class="wm:text-base wm:font-semibold">{{ t.title }}</h3>
    <p class="wm:text-sm">{{ t.detail }}</p>
    <UButton
      type="button"
      size="sm"
      color="neutral"
      variant="outline"
      :label="t.preview"
      :aria-disabled="clipboard.pending.value ? 'true' : undefined"
      data-testid="help-diagnostics-preview"
      @click="inspect"
    />
    <template v-if="report !== undefined">
      <pre
        ref="report"
        tabindex="0"
        :aria-label="t.previewLabel"
        class="wm:w-full wm:rounded-md wm:border wm:border-default wm:p-3 wm:text-sm wm:whitespace-pre-wrap wm:wrap-anywhere"
        data-testid="help-diagnostics-text"
        >{{ report }}</pre>
      <UButton
        type="button"
        size="sm"
        :label="t.copy"
        :aria-disabled="clipboard.pending.value ? 'true' : undefined"
        data-testid="help-diagnostics-copy"
        @click="copy"
      />
    </template>
    <p
      v-if="status === 'copied'"
      role="status"
      class="wm:text-sm"
      data-testid="help-diagnostics-status"
    >
      {{ t.copied }}
    </p>
    <ErrorNotice v-else-if="status" :message="status" :handlers="{ retry: copy }" />
  </section>
</template>
