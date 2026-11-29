<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, shallowRef } from "vue";
import type { Dispatch, DispatchCorrection } from "../../../application/outbox";
import { OpenNoteButton } from "../../notes";
import { useMessages } from "../../shell";
import DispatchReceiptDetails from "./DispatchReceiptDetails.vue";

const props = defineProps<{
  receipt: Dispatch;
  community: string;
  corrections: readonly DispatchCorrection[];
}>();
const emit = defineEmits<{ correct: [row: Dispatch, trigger: HTMLElement] }>();
const t = useMessages().outbox.dispatch;
const expanded = shallowRef(false);
const title = computed(() => props.receipt.values.title ?? props.receipt.fileName);
const summary = computed(() =>
  [props.receipt.values.sent_on, props.community, props.receipt.values.recipient_label]
    .filter(Boolean)
    .join(" · "),
);
</script>

<template>
  <li
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-3 wm:rounded-md wm:border wm:border-default wm:p-3"
    data-testid="outbox-dispatch-receipt"
  >
    <div class="wm:flex wm:flex-wrap wm:items-start wm:justify-between wm:gap-2">
      <div class="wm:flex wm:min-w-0 wm:flex-col wm:gap-1">
        <h4 tabindex="-1" data-focus="name" class="wm:text-sm wm:font-semibold wm:wrap-anywhere">
          {{ title }}
        </h4>
        <p class="wm:text-sm wm:text-muted">{{ summary }}</p>
      </div>
      <UButton
        type="button"
        size="sm"
        color="neutral"
        variant="outline"
        :label="expanded ? t.hide : t.open"
        :aria-expanded="expanded"
        data-focus="edit"
        data-testid="outbox-dispatch-open"
        @click="expanded = !expanded"
      />
    </div>
    <template v-if="expanded">
      <DispatchReceiptDetails :receipt="receipt" :corrections="corrections" />
      <div class="wm:flex wm:flex-wrap wm:items-start wm:gap-2">
        <UButton
          v-if="receipt.editable"
          type="button"
          size="sm"
          color="neutral"
          variant="outline"
          :label="t.correct"
          data-testid="outbox-dispatch-correct"
          @click="(event: Event) => emit('correct', receipt, event.currentTarget as HTMLElement)"
        />
        <OpenNoteButton :path="receipt.path" :name="title" />
      </div>
    </template>
  </li>
</template>
