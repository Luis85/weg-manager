<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, nextTick, onMounted, shallowRef, useTemplateRef } from "vue";
import type { Community } from "../../../application/communities";
import {
  previewBundleDispatch,
  previewOwnerDispatch,
  type DispatchPreview,
} from "../../../application/outbox";
import { GoogleGmailAction } from "../../google";
import { ErrorNotice, useMessages, useQuery } from "../../shell";
import type { DispatchIntent } from "../dispatch-intent";
import OutboxDispatchForm from "./OutboxDispatchForm.vue";

const props = defineProps<{ intent: DispatchIntent; communities: readonly Community[] }>();
const emit = defineEmits<{ saved: [id: string]; cancel: []; dirty: [value: boolean] }>();
const t = useMessages().outbox;
const root = useTemplateRef<HTMLElement>("root");
const bundle = useQuery(previewBundleDispatch);
const owner = useQuery(previewOwnerDispatch);
const preview = shallowRef<DispatchPreview>();
const query = props.intent.kind === "message-bundle" ? bundle : owner;
const message = computed(() => query.message.value);
const community = computed(() => {
  const row = props.communities.find(({ id }) => id === preview.value?.communityId);
  return row?.values.name ?? row?.fileName ?? t.unknownCommunity;
});
onMounted(async () => {
  const request = props.intent;
  const result =
    request.kind === "message-bundle"
      ? await bundle.run(request.source, request.preview, request.resend)
      : await owner.run(request.source, request.preview, request.resend);
  if (result._tag !== "success") return;
  preview.value = result.value;
  await nextTick();
  root.value?.querySelector<HTMLElement>("[data-testid=outbox-dispatch-date]")?.focus();
});
</script>

<template>
  <div ref="root" class="wm:min-h-full">
    <GoogleGmailAction
      v-if="preview"
      :dispatch="preview"
      :community="community"
      class="wm:px-4 wm:pt-4 wm:sm:px-6"
    />
    <OutboxDispatchForm
      v-if="preview"
      :preview="preview"
      :community="community"
      @saved="emit('saved', $event)"
      @cancel="emit('cancel')"
      @dirty="emit('dirty', $event)"
    />
    <div v-else class="wm:flex wm:flex-col wm:items-start wm:gap-3 wm:p-4">
      <ErrorNotice v-if="message" :message="message" />
      <p v-else-if="query.pending.value" role="status" class="wm:text-sm wm:text-muted">
        {{ t.loading }}
      </p>
      <UButton
        type="button"
        color="neutral"
        variant="outline"
        :label="t.cancel"
        data-autofocus
        @click="emit('cancel')"
      />
    </div>
  </div>
</template>
