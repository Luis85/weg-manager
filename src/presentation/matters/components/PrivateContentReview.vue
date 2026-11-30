<script setup lang="ts">
import { computed, onMounted, watch } from "vue";
import {
  applyTextRemoval,
  decideOriginalRemoval,
  previewOriginalRemoval,
  readTextRemoval,
  type RetentionDecision,
} from "../../../application/matters";
import { ErrorNotice, useCommand, useMessages, useQuery } from "../../shell";
import type { PrivateTextSelection, RetentionTarget } from "../private-content";
import PrivateContentDecisionForm from "./PrivateContentDecisionForm.vue";

const props = defineProps<{ target: RetentionTarget }>();
const emit = defineEmits<{
  saved: [decision: "retain" | "remove"];
  pending: [pending: boolean];
  cancel: [];
}>();
const t = useMessages().matters.privateContent;
const readText = useQuery(readTextRemoval);
const readOriginal = useQuery(previewOriginalRemoval);
const saveText = useCommand(applyTextRemoval);
const saveOriginal = useCommand(decideOriginalRemoval);
const pending = computed(() => saveText.pending.value || saveOriginal.pending.value);
const message = computed(() => saveText.message.value ?? saveOriginal.message.value);
const failure = computed(() => readText.message.value ?? readOriginal.message.value);
const preview = computed(() => readText.value.value ?? readOriginal.value.value);
onMounted(() => {
  const target = props.target;
  if (target.kind === "original") void readOriginal.run(target.source, target.path);
  else void readText.run(target);
});
watch(pending, (value) => emit("pending", value), { flush: "sync" });

const save = async (choice: RetentionDecision, selection?: PrivateTextSelection) => {
  if (pending.value) return;
  const text = readText.value.value;
  const original = readOriginal.value.value;
  const outcome =
    text === undefined
      ? original === undefined
        ? undefined
        : await saveOriginal.run(original, choice)
      : await saveText.run(text, { ...choice, ...(selection === undefined ? {} : { selection }) });
  if (outcome?._tag === "success") emit("saved", choice.decision);
};
</script>

<template>
  <div class="wm:flex wm:flex-col wm:gap-3">
    <p
      v-if="readText.pending.value || readOriginal.pending.value"
      role="status"
      class="wm:text-muted"
    >
      {{ t.loading }}
    </p>
    <ErrorNotice v-if="failure" :message="failure" />
    <PrivateContentDecisionForm
      v-if="preview"
      :references="preview.references"
      :text="readText.value.value?.text"
      :original="readOriginal.value.value?.path"
      :blocked="readOriginal.value.value?.blocked ?? false"
      :pending="pending"
      :message="message"
      @decide="save"
      @cancel="emit('cancel')"
    />
  </div>
</template>
