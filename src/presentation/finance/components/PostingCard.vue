<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed } from "vue";
import type { InvoiceLedger, PostingRow } from "../../../application/finance";
import FinanceFacts from "./FinanceFacts.vue";
import { useMessages } from "../../shell";
import type { EntryAction } from "../form-fields";
import MovementRowView from "./MovementRow.vue";

const props = defineProps<{
  ledger: InvoiceLedger;
  posting: PostingRow;
  editing: boolean;
  refreshing: boolean;
}>();
const emit = defineEmits<{ start: [action: EntryAction, event: MouseEvent] }>();
const t = useMessages().finance;
const labels = t.fields;
const values = computed(() => props.posting.values);
const source = computed(() =>
  props.ledger.sources.find(({ value }) => value === values.value.source_id),
);
const amount = (cents: number | undefined) => (cents === undefined ? t.unknown : t.amount(cents));
const facts = computed(() => {
  const {
    posted_on,
    invoice_kind,
    due_on,
    amount_cents,
    credited_cents,
    payable_cents,
    review_note,
  } = values.value;
  return [
    { label: labels.supplier_id, value: props.posting.supplierLabel ?? t.unknown },
    { label: labels.source_id, value: props.posting.sourceLabel ?? t.unknown },
    { label: labels.posted_on, value: posted_on ?? t.unknown },
    { label: labels.due_on, value: due_on ?? t.unknown },
    { label: labels.invoice_kind, value: invoice_kind ? t.kinds[invoice_kind] : t.unknown },
    { label: labels.total, value: amount(amount_cents) },
    { label: labels.credited_cents, value: amount(credited_cents) },
    { label: labels.payable_cents, value: amount(payable_cents) },
    { label: labels.review_note, value: review_note ?? t.unknown },
  ];
});
const title = computed(
  () =>
    [values.value.invoice_number, values.value.version].filter(Boolean).join(" · ") || t.unknown,
);
const balance = computed(() => {
  if (props.refreshing) return t.loading;
  const result = props.posting.balance;
  return result.state === "unclear"
    ? t.states.unclear
    : `${t.states[result.state]} · ${t.amount(Math.abs(result.cents))}`;
});
const writable = computed(() => props.posting.valid && !props.posting.previous);
const revisable = computed(() => props.posting.revisable && !props.posting.previous);
const act = (kind: "posting" | "payment", event: MouseEvent) => {
  if (props.editing) return;
  const posting = props.posting;
  emit("start", kind === "posting" ? { kind, previous: posting } : { kind, posting }, event);
};
</script>
<template>
  <article
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-3 wm:rounded-md wm:border wm:border-default wm:p-3"
    data-testid="finance-posting"
    :data-posting-id="posting.id"
    :data-posting-version="values.version"
  >
    <h3 class="wm:font-semibold wm:wrap-anywhere">{{ title }}</h3>
    <p v-if="posting.previous" class="wm:text-sm wm:text-muted">{{ t.previous }}</p>
    <p>
      <span class="wm:text-sm wm:text-muted">{{ t.manualBalance }}</span><br /><strong
        data-testid="finance-balance"
        >{{ balance }}</strong
      >
    </p>
    <FinanceFacts :facts="facts" :source="source" />
    <div v-if="revisable" class="wm:flex wm:flex-wrap wm:gap-2">
      <UButton
        v-if="writable"
        type="button"
        color="neutral"
        variant="outline"
        :aria-disabled="editing"
        :label="t.addPayment"
        data-testid="finance-add-payment"
        @click="act('payment', $event)"
      />
      <UButton
        type="button"
        color="neutral"
        variant="outline"
        :aria-disabled="editing"
        :label="t.revise"
        data-testid="finance-revise-posting"
        @click="act('posting', $event)"
      />
    </div>
    <section v-if="posting.movements.length" class="wm:flex wm:flex-col wm:gap-2">
      <h4 class="wm:text-sm wm:font-semibold">{{ t.movements }}</h4>
      <ul class="wm:flex wm:flex-col wm:gap-4">
        <MovementRowView
          v-for="movement in posting.movements"
          :key="movement.path"
          :movement="movement"
          :posting="posting"
          :ledger="ledger"
          :editing="editing"
          @start="(action, event) => emit('start', action, event)"
        />
      </ul>
    </section>
  </article>
</template>
