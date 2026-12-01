<script setup lang="ts">
import { computed, shallowRef, useId } from "vue";
import { useMessages } from "../../shell";
import type { PrivateTextSelection } from "../private-content";

const props = defineProps<{ text: string }>();
const emit = defineEmits<{ select: [selection: PrivateTextSelection | undefined] }>();
const t = useMessages().matters.privateContent;
const textId = useId();
const hintId = useId();
const selection = shallowRef<PrivateTextSelection>();
const selectedText = computed(() => {
  const range = selection.value;
  return range === undefined ? undefined : props.text.slice(range.start, range.end);
});
const select = (event: Event) => {
  const input = event.currentTarget as HTMLTextAreaElement;
  const { selectionStart: start, selectionEnd: end } = input;
  if (selection.value?.start === start && selection.value.end === end) return;
  selection.value = start < end ? { start, end } : undefined;
  emit("select", selection.value);
};
</script>

<template>
  <div class="wm:flex wm:flex-col wm:gap-1">
    <label :for="textId" class="wm:text-sm wm:font-medium">{{ t.text }}</label>
    <p :id="hintId" class="wm:text-sm wm:text-muted">{{ t.textHint }}</p>
    <textarea
      :id="textId"
      :value="text"
      :aria-describedby="hintId"
      class="wm:w-full wm:min-h-24 wm:font-mono"
      readonly
      data-testid="private-content-text"
      @select="select"
      @keyup="select"
      @pointerup="select"
    />
    <div v-if="selectedText" class="wm:rounded wm:border wm:border-default wm:p-2">
      <p class="wm:text-sm wm:font-medium">{{ t.selection }}</p>
      <p class="wm:whitespace-pre-wrap wm:wrap-break-word" data-testid="retention-selection">
        {{ selectedText }}
      </p>
    </div>
  </div>
</template>
