<script setup lang="ts">
import { computed } from "vue";
import {
  correctBankTransaction,
  recordBankTransaction,
  type InvoiceLedger,
  type PostingRow,
  type MovementRow,
} from "../../../application/finance";
import {
  ASSIGNMENTS,
  PAYMENT_STATUSES,
  RECEIPT_STATES,
  validateBankTransaction,
  type Assignment,
  type BankTransactionInput,
} from "../../../domain/finance";
import { useCommand, useMessages } from "../../shell";
import { enumOptions, inputField, moneyInput, type Draft } from "../form-fields";
import FinanceForm from "./FinanceForm.vue";

const props = defineProps<{
  ledger: InvoiceLedger;
  posting: PostingRow;
  correction?: MovementRow | undefined;
  resolve?: boolean;
}>();
const emit = defineEmits<{ done: []; cancel: [] }>();
const t = useMessages().finance;
const labels = t.fields;
const post = props.posting;
const prior = props.correction?.values;
const create = useCommand(recordBankTransaction);
const correct = useCommand(correctBankTransaction);
const command = props.correction ? correct : create;
const initial = {
  amount_cents: moneyInput(prior?.amount_cents),
  payment_status: prior?.payment_status ?? "prepared",
  value_date: prior?.value_date ?? "",
  receipt_state: props.resolve ? "available" : (prior?.receipt_state ?? "missing"),
  source_id: props.resolve ? "" : (prior?.source_id ?? ""),
  payment_ref: prior?.payment_ref ?? "",
  assignment: props.resolve ? "additional" : (props.correction?.assignment ?? "unclear"),
};
const fields = [
  inputField("amount_cents", "finance-payment-amount", labels.amount_cents, {
    required: true,
    help: t.amountHint,
  }),
  inputField("payment_status", "finance-payment-status", labels.payment_status, {
    options: PAYMENT_STATUSES.filter((status) => status !== "cancelled").map((value) => ({
      value,
      label: t.statuses[value],
    })),
    required: true,
  }),
  inputField("value_date", "finance-payment-date", labels.value_date, {
    type: "date",
    requiredWhen: (values) => values["payment_status"] === "reported_paid",
  }),
  inputField("receipt_state", "finance-payment-receipt", labels.receipt_state, {
    options: RECEIPT_STATES.map((value) => ({ value, label: t.receipts[value] })),
    required: true,
  }),
  inputField("source_id", "finance-payment-source", labels.source_id, {
    options: [{ value: "", label: t.choose }, ...props.ledger.sources],
  }),
  inputField("payment_ref", "finance-payment-reference", labels.payment_ref),
  inputField("assignment", "finance-payment-assignment", labels.assignment, {
    options: enumOptions(t.assignments),
    required: true,
  }),
];
const targets =
  props.correction === undefined
    ? props.ledger.relatedPostings.filter(({ value }) => value !== post.id)
    : [];
const affected = (values: Draft) =>
  targets.filter(({ value }) => values[value] === "on").map(({ value }) => value);
const draft = (values: Draft): BankTransactionInput => ({
  ...initial,
  ...values,
  community_id: props.ledger.communityId,
  corrects_id: props.correction?.id ?? "",
  cost_posting_ids: [post.id, ...affected(values)],
  assignments: [],
});
const validate = (values: Draft) => {
  const keys = validateBankTransaction(draft(values)).map(({ key }) => key);
  if (props.resolve && !values["source_id"]) keys.push("source_id");
  return keys;
};
const visibleFields = props.resolve ? fields.filter(({ name }) => name === "source_id") : fields;
const heading = computed(() => {
  if (props.resolve) return t.resolve;
  return props.correction ? t.correct : t.addPayment;
});
const resolutionAmount =
  prior?.amount_cents === undefined ? t.unknown : t.amount(prior.amount_cents);
const save = async (values: Draft) => {
  const others = affected(values);
  const selected: Assignment =
    ASSIGNMENTS.find((entry) => entry === values["assignment"]) ?? "unclear";
  const assignment = others.length > 0 ? "unclear" : selected;
  const input = draft(values);
  const result =
    props.correction === undefined
      ? await create.run(props.ledger, post, input, assignment, others)
      : await correct.run(props.ledger, post, props.correction, input, assignment);
  if (result._tag === "success") emit("done");
};
</script>
<template>
  <FinanceForm
    :title="heading"
    form-id="finance-payment-form"
    save-id="finance-payment-save"
    :fields="visibleFields"
    :targets="targets"
    :initial="initial"
    :validate="validate"
    :pending="command.pending.value"
    :message="command.message.value"
    @submit="save"
    @cancel="emit('cancel')"
  >
    <p v-if="resolve" class="wm:text-sm">{{ t.resolveHint }} {{ resolutionAmount }}</p>
    <p class="wm:text-sm">{{ post.values.invoice_number }} · {{ post.values.version }}</p>
  </FinanceForm>
</template>
