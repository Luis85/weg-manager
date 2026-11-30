<script setup lang="ts">
import { computed } from "vue";
import type { Source } from "../../../application/matters";
import type { HistoryEntry } from "../../../domain/matters";
import { OpenNoteButton } from "../../notes";
import { useMessages } from "../../shell";

const props = defineProps<{ entry: HistoryEntry; source: Source | undefined }>();
const t = useMessages().matters.reactions;
const evidence = computed(() => {
  if (props.source !== undefined) return props.source.values.subject ?? props.source.fileName;
  return props.entry.source_id === undefined ? props.entry.source : t.missingSource;
});
const facts = computed(() =>
  [
    { id: "due", label: t.due, value: props.entry.due_on },
    { id: "remaining", label: t.remaining, value: props.entry.remaining },
    { id: "outcome", label: t.outcome, value: props.entry.expected_outcome },
  ].filter(({ value }) => value !== undefined),
);
</script>

<template>
  <div
    v-if="evidence"
    class="wm:flex wm:flex-wrap wm:items-center wm:gap-2 wm:text-xs"
    data-testid="reaction-history-evidence"
  >
    <p>
      <strong>{{ t.source }}</strong> {{ evidence }}
    </p>
    <OpenNoteButton v-if="source" :path="source.path" :name="evidence" />
  </div>
  <dl v-if="facts.length > 0" class="wm:flex wm:flex-col wm:gap-1 wm:text-xs">
    <div v-for="fact in facts" :key="fact.id" :data-testid="`reaction-history-${fact.id}`">
      <dt class="wm:inline wm:font-semibold">{{ fact.label }}</dt>
      <dd class="wm:ml-1 wm:inline">{{ fact.value }}</dd>
    </div>
  </dl>
</template>
