<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { nextTick, onDeactivated, shallowRef, useTemplateRef } from "vue";
import { useMessages } from "../shell";

const props = defineProps<{ pending: boolean; saved: boolean }>();
const emit = defineEmits<{ save: []; reset: [] }>();
const t = useMessages().chat;
const root = useTemplateRef<HTMLElement>("root");
const confirming = shallowRef(false);
const focus = (id: string) => {
  void nextTick(() =>
    root.value?.querySelector<HTMLElement>('[data-testid="' + id + '"]')?.focus(),
  );
};
const requestReset = () => {
  if (props.saved) {
    emit("reset");
    return;
  }
  confirming.value = true;
  focus("chat-keep");
};
const keep = () => {
  confirming.value = false;
  focus("chat-reset");
};
onDeactivated(() => {
  confirming.value = false;
});
</script>

<template>
  <div ref="root" class="wm:mt-3 wm:flex wm:flex-col wm:gap-2">
    <div class="wm:flex wm:flex-wrap wm:items-baseline wm:gap-2">
      <UButton
        type="button"
        variant="outline"
        color="neutral"
        :disabled="pending || saved"
        :label="t.save"
        data-testid="chat-save"
        @click="emit('save')"
      />
      <UButton
        type="button"
        variant="outline"
        color="neutral"
        :disabled="pending || confirming"
        :label="t.reset"
        data-testid="chat-reset"
        @click="requestReset"
      />
      <p v-if="saved" role="status" data-testid="chat-saved">{{ t.saved }}</p>
    </div>
    <section v-if="confirming" class="wm:flex wm:flex-col wm:gap-2">
      <p role="status">{{ t.unsaved }}</p>
      <div class="wm:flex wm:flex-wrap wm:gap-2">
        <UButton
          type="button"
          variant="outline"
          color="neutral"
          :label="t.keep"
          data-testid="chat-keep"
          @click="keep"
        />
        <UButton
          type="button"
          variant="outline"
          color="error"
          :disabled="pending"
          :label="t.discard"
          data-testid="chat-discard"
          @click="emit('reset')"
        />
      </div>
    </section>
  </div>
</template>
