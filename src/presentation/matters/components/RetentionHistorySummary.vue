<script setup lang="ts">
import { computed } from "vue";
import type { parseRetentionHistory } from "../../../domain/matters";
import { useMessages } from "../../shell";

const props = defineProps<{
  history: NonNullable<ReturnType<typeof parseRetentionHistory>>;
  entryId?: string;
}>();
const { matters, shell } = useMessages();
const t = matters.privateContent;
const date = new Intl.DateTimeFormat(shell.language, { dateStyle: "medium" });
const latest = computed(() => props.history.findLast((entry) => entry.entry_id === props.entryId));
const removed = computed(() =>
  props.entryId === undefined
    ? props.history.filter((entry) => entry.target === "original" && entry.decision === "remove")
        .length
    : 0,
);
</script>

<template>
  <p v-if="latest" class="wm:text-xs wm:text-muted" data-testid="retention-audit">
    {{
      t.audit(
        t.targets[latest.target],
        t.decisions[latest.decision],
        date.format(new Date(latest.at)),
        t.reasons[latest.reason],
      )
    }}
  </p>
  <p v-if="removed > 0" class="wm:text-xs wm:text-muted" data-testid="retention-removed-original">
    {{ t.removedOriginals(removed) }}
  </p>
</template>
