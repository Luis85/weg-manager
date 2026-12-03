<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed } from "vue";
import type { InvoiceLedger, MovementRow, PostingRow } from "../../../application/finance";
import FinanceFacts from "./FinanceFacts.vue";
import { useMessages } from "../../shell";
import type { EntryAction } from "../form-fields";

const props = defineProps<{
  ledger: InvoiceLedger;
  posting: PostingRow;
  movement: MovementRow;
  editing: boolean;
}>();
const emit = defineEmits<{ start: [action: EntryAction, event: MouseEvent] }>();
const t = useMessages().finance;
const labels = t.fields;
const values = computed(() => props.movement.values);
const active = computed(
  () => !props.movement.superseded && values.value.payment_status !== "cancelled",
);
const collective = computed(() => active.value && (values.value.cost_posting_ids?.length ?? 0) > 1);
const source = computed(() =>
  props.ledger.sources.find(({ value }) => value === values.value.source_id),
);
const amount = computed(() =>
  values.value.amount_cents === undefined ? t.unknown : t.amount(values.value.amount_cents),
);
const awaiting = computed(
  () => active.value && (props.movement.needsReview || props.movement.assignment === "unclear"),
);
const facts = computed(() => {
  const { payment_status, receipt_state, value_date, payment_ref } = values.value;
  return [
    {
      label: labels.payment_status,
      value: payment_status ? t.statuses[payment_status] : t.unknown,
    },
    { label: labels.receipt_state, value: receipt_state ? t.receipts[receipt_state] : t.unknown },
    { label: labels.value_date, value: value_date ?? t.unknown },
    { label: labels.assignment, value: t.assignments[props.movement.assignment] },
    { label: labels.payment_ref, value: payment_ref ?? t.unknown },
  ];
});
const actions = computed(() => {
  const { movement, posting } = props;
  if (
    posting.previous ||
    !posting.valid ||
    !movement.valid ||
    movement.superseded ||
    movement.values.payment_status === "cancelled"
  )
    return [];
  const cancellation = {
    kind: "cancel",
    id: "finance-cancel-payment",
    label: t.cancelPayment,
  } as const;
  return collective.value
    ? [{ kind: "resolve", id: "finance-resolve-payment", label: t.resolve } as const, cancellation]
    : [
        { kind: "review", id: "finance-review-payment", label: t.review } as const,
        { kind: "payment", id: "finance-correct-payment", label: t.correct } as const,
        cancellation,
      ];
});
const act = (kind: "cancel" | "resolve" | "review" | "payment", event: MouseEvent) => {
  if (props.editing) return;
  const { posting, movement } = props;
  const action: EntryAction =
    kind === "payment" ? { kind, posting, correction: movement } : { kind, posting, movement };
  emit("start", action, event);
};
</script>
<template>
  <li
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-1"
    data-testid="finance-movement"
    :data-movement-id="movement.id"
  >
    <p class="wm:font-medium">{{ amount }}</p>
    <FinanceFacts :facts="facts" :source="source" />
    <p v-if="movement.superseded" class="wm:text-sm">{{ t.superseded }}</p>
    <p v-if="movement.duplicate" class="wm:text-sm" data-testid="finance-duplicate">
      {{ t.duplicate }}
    </p>
    <p v-if="collective" class="wm:text-sm" data-testid="finance-shared">{{ t.shared }}</p>
    <p v-else-if="awaiting" class="wm:text-sm">{{ t.needsReview }}</p>
    <div class="wm:flex wm:flex-wrap wm:gap-2">
      <UButton
        v-for="action in actions"
        :key="action.kind"
        type="button"
        color="neutral"
        size="sm"
        variant="outline"
        :label="action.label"
        :aria-disabled="editing"
        :data-testid="action.id"
        @click="act(action.kind, $event)"
      />
    </div>
  </li>
</template>
