<script setup lang="ts">
import UModal from "@nuxt/ui/components/Modal.vue";
import { shallowRef, watch } from "vue";
import { useMessages, useModal } from "../../shell";
import type { RetentionIntent, RetentionTarget } from "../private-content";
import PrivateContentReview from "./PrivateContentReview.vue";

const props = defineProps<{ intent: RetentionIntent | undefined; fallback: HTMLElement | null }>();
const emit = defineEmits<{
  close: [];
  saved: [target: RetentionTarget, decision: "retain" | "remove"];
}>();
const t = useMessages().matters.privateContent;
const pending = shallowRef(false);
let opener: HTMLElement | undefined;
watch(
  () => props.intent,
  (intent) => {
    if (intent !== undefined) opener = intent.opener;
  },
);
const close = () => {
  if (!pending.value) emit("close");
};
const content = useModal(
  () => props.intent !== undefined,
  () => {
    const focus = opener?.isConnected === true ? opener : props.fallback;
    opener = undefined;
    focus?.focus();
  },
);
const saved = (decision: "retain" | "remove") => {
  if (props.intent === undefined) return;
  emit("saved", props.intent.target, decision);
  emit("close");
};
</script>

<template>
  <UModal
    :open="intent !== undefined"
    :title="t.title"
    :description="t.description"
    :content="content"
    :close="!pending"
    :dismissible="!pending"
    @update:open="!$event && close()"
  >
    <template #body>
      <PrivateContentReview
        v-if="intent"
        :target="intent.target"
        @saved="saved"
        @pending="pending = $event"
        @cancel="close"
      />
    </template>
  </UModal>
</template>
