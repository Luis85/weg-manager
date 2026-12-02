<script setup lang="ts">
import { computed } from "vue";
import type { SourceCaptureProgress } from "../../../application/matters";
import type { UserMessage } from "../../../application/shell";
import { OpenNoteButton } from "../../notes";
import { ErrorNotice, useMessages } from "../../shell";
import SourceCaptureActions from "./SourceCaptureActions.vue";

const props = defineProps<{
  recovery: SourceCaptureProgress;
  pending: boolean;
  message: UserMessage | undefined;
}>();
const emit = defineEmits<{ resume: []; end: [] }>();
const t = useMessages().matters.sources.recovery;
const saved = computed(() => props.recovery.notePath !== undefined);
const busy = computed(() => props.pending || props.recovery.running);
const title = computed(() => (saved.value ? t.savedTitle : t.title));
const text = computed(() => (saved.value ? "" : props.recovery.text));
const status = computed(() => {
  if (busy.value) return t.running;
  return saved.value ? t.saved : t.waiting;
});
const groups = computed(() => {
  const { originals, copied, pendingMoves } = props.recovery;
  const files = saved.value
    ? [{ id: "source-capture-remaining", title: t.remaining, items: pendingMoves }]
    : [
        { id: "source-capture-originals", title: t.originals, items: originals },
        { id: "source-capture-copies", title: t.copies, items: copied },
      ];
  return files.filter(({ items }) => items.length > 0);
});
</script>

<template>
  <section
    class="wm:flex wm:flex-col wm:gap-3 wm:rounded-md wm:border wm:border-default wm:p-3"
    :aria-label="title"
    data-testid="source-capture-recovery"
  >
    <h4 class="wm:text-sm wm:font-semibold">{{ title }}</h4>
    <p role="status" class="wm:text-sm wm:text-muted">{{ status }}</p>
    <p class="wm:text-sm wm:font-medium wm:wrap-anywhere">{{ recovery.subject }}</p>
    <OpenNoteButton v-if="recovery.notePath" :path="recovery.notePath" :name="recovery.subject" />
    <p v-if="text" class="wm:text-sm wm:wrap-anywhere wm:whitespace-pre-wrap">{{ text }}</p>
    <div v-for="group in groups" :key="group.id" class="wm:text-xs">
      <p>{{ group.title }}</p>
      <ul :data-testid="group.id">
        <li v-for="(name, index) in group.items" :key="index" class="wm:font-mono wm:wrap-anywhere">
          {{ name }}
        </li>
      </ul>
    </div>
    <ErrorNotice v-if="message" :message="message" />
    <SourceCaptureActions :saved="saved" :busy="busy" @resume="emit('resume')" @end="emit('end')" />
  </section>
</template>
