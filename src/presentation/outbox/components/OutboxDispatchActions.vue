<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed } from "vue";
import { dispatchList, dispatchListChanges, type Dispatch } from "../../../application/outbox";
import { useMessages, useStream } from "../../shell";
import type { DispatchIntent } from "../dispatch-intent";

const props = defineProps<{
  kind: DispatchIntent["kind"];
  sourceId: string | undefined;
  communityId: string | undefined;
  busy: boolean;
}>();
const emit = defineEmits<{ begin: [previous: Dispatch | undefined, trigger: HTMLElement] }>();
const t = useMessages().outbox.dispatch;
const dispatches = useStream(dispatchList, dispatchListChanges);
const prior = computed(() => {
  const key = props.kind === "message-bundle" ? "message_bundle_id" : "owner_information_id";
  return dispatches.value.records.filter(
    (item) => item.values[key] === props.sourceId && item.values.community_id === props.communityId,
  );
});
const actions = computed(() => {
  if (props.sourceId === undefined || !dispatches.value.ready) return [];
  if (prior.value.length === 0) {
    return [{ key: "initial", label: t.record, testId: "outbox-dispatch", receipt: undefined }];
  }
  return prior.value
    .filter(({ editable }) => editable)
    .map((receipt) => ({
      key: receipt.path,
      label: t.resendFor(receipt.values.sent_on ?? "", receipt.values.recipient_label ?? ""),
      testId: "outbox-dispatch-resend",
      receipt,
    }));
});
const begin = (event: Event, receipt?: Dispatch) => {
  if (!props.busy) emit("begin", receipt, event.currentTarget as HTMLElement);
};
</script>

<template>
  <div v-if="actions.length > 0" class="wm:flex wm:flex-col wm:items-start wm:gap-2">
    <p v-if="prior.length > 0" class="wm:text-xs wm:text-muted">{{ t.duplicateHint }}</p>
    <UButton
      v-for="action in actions"
      :key="action.key"
      type="button"
      color="neutral"
      variant="outline"
      :label="action.label"
      :aria-disabled="busy ? 'true' : undefined"
      :data-testid="action.testId"
      @click="begin($event, action.receipt)"
    />
  </div>
</template>
