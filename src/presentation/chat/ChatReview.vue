<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useId, useTemplateRef } from "vue";
import type { ChatPreview } from "../../application/chat";
import { useMessages } from "../shell";
import ChatHistory from "./ChatHistory.vue";

defineProps<{ preview: ChatPreview; canSend: boolean }>();
const emit = defineEmits<{ send: []; close: [] }>();
const t = useMessages().chat;
const id = useId();
const heading = useTemplateRef<HTMLHeadingElement>("heading");
defineExpose({ focus: () => heading.value?.focus() });
</script>

<template>
  <section
    :aria-labelledby="id"
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-3 wm:rounded-md wm:border wm:border-default wm:p-3"
    data-testid="chat-preview"
  >
    <h3 :id="id" ref="heading" tabindex="-1" class="wm:text-base wm:font-semibold">
      {{ t.reviewTitle }}
    </h3>
    <p class="wm:text-sm">{{ t.scope }} · {{ preview.communityName }}</p>
    <section v-if="preview.history.length" data-testid="chat-review-history">
      <h4 class="wm:font-medium">{{ t.reviewHistory }}</h4>
      <ChatHistory :turns="preview.history" preview />
    </section>
    <section v-if="preview.context.length">
      <h4 class="wm:font-medium">{{ t.reviewContext }}</h4>
      <dl class="wm:flex wm:flex-col wm:gap-2">
        <div v-for="excerpt in preview.context" :key="excerpt.id" class="wm:min-w-0">
          <dt class="wm:font-medium wm:wrap-anywhere">{{ excerpt.title }}</dt>
          <dd class="wm:whitespace-pre-wrap wm:wrap-anywhere">{{ excerpt.text }}</dd>
        </div>
      </dl>
    </section>
    <section>
      <h4 class="wm:font-medium">{{ t.prompt }}</h4>
      <p class="wm:whitespace-pre-wrap wm:wrap-anywhere">{{ preview.prompt }}</p>
    </section>
    <div class="wm:flex wm:flex-wrap wm:gap-2">
      <UButton
        type="button"
        :disabled="!canSend"
        :label="t.send"
        data-testid="chat-send"
        @click="emit('send')"
      />
      <UButton
        type="button"
        color="neutral"
        variant="outline"
        :label="t.cancelReview"
        @click="emit('close')"
      />
    </div>
  </section>
</template>
