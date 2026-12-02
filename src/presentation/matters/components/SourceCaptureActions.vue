<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import UModal from "@nuxt/ui/components/Modal.vue";
import { computed, shallowRef, useTemplateRef } from "vue";
import { useMessages, useModal } from "../../shell";

const props = defineProps<{ saved: boolean; busy: boolean }>();
const emit = defineEmits<{ resume: []; end: [] }>();
const messages = useMessages().notes.discard;
const t = useMessages().matters.sources.recovery;
const actions = useTemplateRef<HTMLElement>("actions");
const confirm = shallowRef(false);
const content = useModal(
  () => confirm.value,
  () => actions.value?.querySelector<HTMLElement>("[data-testid=source-capture-end]")?.focus(),
);
const resumeLabel = computed(() => (props.saved ? t.retryMove : t.resume));
const endLabel = computed(() => (props.saved ? t.keepOutside : t.discard));
const disabled = computed(() => (props.busy ? "true" : undefined));
const resume = () => {
  if (!props.busy) emit("resume");
};
const requestEnd = () => {
  if (props.busy) return;
  if (props.saved) emit("end");
  else confirm.value = true;
};
const confirmEnd = () => {
  if (props.busy) return;
  confirm.value = false;
  emit("end");
};
</script>

<template>
  <div ref="actions" class="wm:flex wm:flex-wrap wm:gap-2">
    <UButton
      type="button"
      size="sm"
      :label="resumeLabel"
      :aria-disabled="disabled"
      data-testid="source-capture-resume"
      @click="resume"
    />
    <UButton
      type="button"
      size="sm"
      color="neutral"
      variant="outline"
      :label="endLabel"
      :aria-disabled="disabled"
      data-testid="source-capture-end"
      @click="requestEnd"
    />
  </div>
  <UModal
    v-model:open="confirm"
    :title="t.discard"
    :description="t.discardDetail"
    :content="content"
  >
    <template #footer>
      <div class="wm:flex wm:w-full wm:flex-wrap wm:justify-end wm:gap-2">
        <UButton
          type="button"
          color="neutral"
          variant="outline"
          :label="messages.keep"
          data-autofocus
          data-testid="source-capture-cancel-end"
          @click="confirm = false"
        />
        <UButton
          type="button"
          color="error"
          :label="t.discard"
          :aria-disabled="disabled"
          data-testid="source-capture-confirm-end"
          @click="confirmEnd"
        />
      </div>
    </template>
  </UModal>
</template>
