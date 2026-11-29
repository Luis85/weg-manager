<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef, watch } from "vue";
import type { Matter } from "../../../application/matters";
import type { Dispatch, EscalationCase, EscalationAssignment } from "../../../application/outbox";
import { useMessages } from "../../shell";
import EscalationAssignmentForm from "./EscalationAssignmentForm.vue";
import EscalationReceiptSummary from "./EscalationReceiptSummary.vue";

const props = defineProps<{ entry: EscalationCase }>();
const emit = defineEmits<{ assigned: [] }>();
const t = useMessages().week.escalation;
const root = useTemplateRef<HTMLElement>("root");
const active = shallowRef<{
  matter: Matter;
  receipt: Dispatch;
  previous: EscalationAssignment | undefined;
  button: HTMLElement;
}>();
const byReceipt = computed(() =>
  props.entry.dispatches.map((receipt) => {
    const assignments = props.entry.assignments.filter(
      (item) => item.values.dispatch_id === receipt.id,
    );
    const previous = assignments.length === 1 ? assignments[0] : undefined;
    const corrections = props.entry.corrections.filter(
      (item) => item.values.dispatch_id === receipt.id,
    );
    const stage = previous?.values.stage;
    const status =
      stage === undefined
        ? t.unassigned
        : stage === "not_escalation"
          ? t.notEscalation
          : t.stages[stage];
    return {
      receipt,
      previous,
      corrections,
      label: props.entry.dispatch?.id === receipt.id ? `${status} · ${t.currentReceipt}` : status,
      wording: t.wordingForReceipt(
        receipt.values.sent_on ?? t.unknownDate,
        receipt.values.recipient_label ?? "",
      ),
    };
  }),
);
const begin = async (row: (typeof byReceipt.value)[number], event: Event) => {
  if (active.value !== undefined) return;
  active.value = {
    matter: props.entry.matter,
    receipt: row.receipt,
    previous: row.previous,
    button: event.currentTarget as HTMLElement,
  };
  await nextTick();
  root.value?.querySelector<HTMLElement>("[data-testid=escalation-stage]")?.focus();
};
const close = async () => {
  const button = active.value?.button;
  active.value = undefined;
  await nextTick();
  if (button?.isConnected === true) button.focus();
};
const saved = () => {
  emit("assigned");
  void close();
};
watch(byReceipt, (rows) => {
  const current = active.value;
  if (current !== undefined && !rows.some((row) => row.receipt.path === current.receipt.path)) {
    void close();
  }
});
</script>

<template>
  <section ref="root" class="wm:flex wm:flex-col wm:gap-2" :aria-label="t.receipts">
    <h5 class="wm:text-sm wm:font-semibold">{{ t.receipts }}</h5>
    <p v-if="byReceipt.length === 0" class="wm:text-sm wm:text-muted">{{ t.noReceipts }}</p>
    <ul v-else class="wm:flex wm:flex-col wm:gap-2">
      <li
        v-for="row in byReceipt"
        :key="row.receipt.path"
        class="wm:flex wm:flex-col wm:gap-2"
        data-testid="escalation-receipt"
      >
        <EscalationReceiptSummary
          :receipt="row.receipt"
          :corrections="row.corrections"
          :wording="row.wording"
          :status="row.label"
          :action="row.previous === undefined ? t.assign : t.edit"
          :disabled="active !== undefined"
          @begin="begin(row, $event)"
        />
        <EscalationAssignmentForm
          v-if="active && active.receipt.path === row.receipt.path"
          :matter="active.matter"
          :dispatch="active.receipt"
          :previous="active.previous"
          @saved="saved"
          @cancel="close"
        />
      </li>
    </ul>
  </section>
</template>
