<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import type { UserMessage } from "../../../application/shell";
import { ErrorNotice, useMessages } from "../../shell";
import type { FollowUpResult, QueuedFollowUp } from "../use-follow-up-batch";
import DecisionFollowUpResults from "./DecisionFollowUpResults.vue";

const props = defineProps<{
  entries: readonly QueuedFollowUp[];
  results: readonly FollowUpResult[];
  busy: boolean;
  message: UserMessage | undefined;
}>();
const emit = defineEmits<{ prepare: []; remove: [id: string] }>();
const t = useMessages().week.followUp;
const prepare = () => {
  if (!props.busy) emit("prepare");
};
const remove = (id: string) => {
  if (!props.busy) emit("remove", id);
};
</script>

<template>
  <section
    v-if="entries.length > 0"
    class="wm:flex wm:flex-col wm:items-start wm:gap-3"
    :aria-label="t.staged"
  >
    <h4 class="wm:text-sm wm:font-semibold">{{ t.staged }}</h4>
    <ul class="wm:flex wm:w-full wm:flex-col wm:gap-1">
      <li
        v-for="entry in entries"
        :key="entry.id"
        class="wm:flex wm:flex-wrap wm:items-center wm:justify-between wm:gap-2 wm:text-sm"
      >
        <span
          >{{ entry.title }} · {{ entry.todoTitle }}
          <template v-if="entry.recipientName"
            >· {{ t.message }} · {{ entry.recipientName }}</template
          ></span
        >
        <UButton
          type="button"
          size="xs"
          variant="outline"
          color="neutral"
          :label="t.remove"
          :aria-label="t.removeFor(entry.title)"
          :aria-disabled="busy ? 'true' : undefined"
          @click="remove(entry.id)"
        />
      </li>
    </ul>
    <UButton
      type="button"
      :label="t.prepare(entries.length)"
      :aria-disabled="busy ? 'true' : undefined"
      data-testid="decision-follow-up-prepare"
      @click="prepare"
    />
  </section>
  <ErrorNotice v-if="message" :message="message" />
  <DecisionFollowUpResults :results="results" />
</template>
