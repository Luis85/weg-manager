<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useTemplateRef, watch } from "vue";
import type { UserMessage } from "../../../application/shell";
import { ErrorNotice, useMessages } from "../../shell";
import type { DecisionBatchResult, StagedDecision } from "../use-decision-batch";

const props = defineProps<{
  entries: readonly StagedDecision[];
  results: readonly DecisionBatchResult[];
  pending: boolean;
  message: UserMessage | undefined;
}>();
const emit = defineEmits<{ confirm: []; remove: [id: string] }>();
const t = useMessages().week.decisionAction;
const resultHeading = useTemplateRef<HTMLElement>("resultHeading");
watch(
  () => props.results,
  () => resultHeading.value?.focus(),
  { flush: "post" },
);
</script>

<template>
  <section
    v-if="entries.length > 0"
    class="wm:flex wm:flex-col wm:items-start wm:gap-2"
    :aria-label="t.batchTitle"
  >
    <h4 class="wm:text-sm wm:font-semibold">{{ t.batchTitle }}</h4>
    <ul class="wm:flex wm:w-full wm:flex-col wm:gap-1">
      <li
        v-for="entry in entries"
        :key="entry.id"
        class="wm:flex wm:flex-wrap wm:items-center wm:justify-between wm:gap-2 wm:text-sm"
      >
        <span class="wm:min-w-0 wm:wrap-anywhere">{{ entry.title }} · {{ entry.label }}</span>
        <UButton
          type="button"
          size="xs"
          color="neutral"
          variant="outline"
          :label="t.remove"
          :aria-label="t.removeFor(entry.title)"
          :aria-disabled="pending ? 'true' : undefined"
          @click="emit('remove', entry.id)"
        />
      </li>
    </ul>
    <UButton
      type="button"
      :label="t.confirm(entries.length)"
      :aria-disabled="pending ? 'true' : undefined"
      data-testid="decision-confirm-batch"
      @click="emit('confirm')"
    />
  </section>
  <ErrorNotice v-if="message" :message="message" />
  <section
    v-if="results.length > 0"
    class="wm:flex wm:flex-col wm:gap-1"
    :aria-label="t.batchResults"
    data-testid="decision-batch-results"
  >
    <h4 ref="resultHeading" tabindex="-1" class="wm:text-sm wm:font-semibold">
      {{ t.batchResults }}
    </h4>
    <ul class="wm:flex wm:flex-col wm:gap-1">
      <li
        v-for="result in results"
        :key="result.id"
        class="wm:text-sm wm:wrap-break-word"
        :data-outcome="result.outcome"
        data-testid="decision-batch-result"
      >
        <span>{{ result.title }} · {{ t[result.outcome] }}</span>
        <ErrorNotice v-if="result.message" :message="result.message" />
      </li>
    </ul>
  </section>
</template>
