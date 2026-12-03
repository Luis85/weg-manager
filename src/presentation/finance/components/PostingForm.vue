<script setup lang="ts">
import {
  createCostPosting,
  type InvoiceLedger,
  type PostingRow,
} from "../../../application/finance";
import { INVOICE_KINDS, validateCostPosting, type CostPostingInput } from "../../../domain/finance";
import { useCommand, useMessages } from "../../shell";
import { inputField, type Draft } from "../form-fields";
import FinanceForm from "./FinanceForm.vue";

const props = defineProps<{ ledger: InvoiceLedger; previous?: PostingRow | undefined }>();
const emit = defineEmits<{ done: []; cancel: [] }>();
const t = useMessages().finance;
const labels = t.fields;
const command = useCommand(createCostPosting);
const prior = props.previous?.values;
const initial: CostPostingInput = {
  paying_community_id: props.ledger.communityId,
  matter_id: props.ledger.matterId,
  supplier_id: prior?.supplier_id ?? "",
  source_id: "",
  invoice_number: prior?.invoice_number ?? "",
  posted_on: "",
  version: "",
  invoice_kind: prior?.invoice_kind ?? "single",
  amount_cents: "",
  credited_cents: "",
  payable_cents: "",
  due_on: "",
  review_note: "",
  supersedes_id: props.previous?.id ?? "",
};
const empty = { value: "", label: t.choose };
const fields = [
  inputField("supplier_id", "finance-posting-supplier", labels.supplier_id, {
    options: [empty, ...props.ledger.suppliers],
    required: true,
  }),
  inputField("source_id", "finance-posting-source", labels.source_id, {
    options: [empty, ...props.ledger.sources],
    required: true,
  }),
  inputField("invoice_number", "finance-posting-number", labels.invoice_number, { required: true }),
  inputField("posted_on", "finance-posting-date", labels.posted_on, {
    type: "date",
    required: true,
  }),
  inputField("version", "finance-posting-version", labels.version, { required: true }),
  inputField("invoice_kind", "finance-posting-kind", labels.invoice_kind, {
    options: INVOICE_KINDS.map((value) => ({ value, label: t.kinds[value] })),
    required: true,
  }),
  inputField("amount_cents", "finance-posting-total", labels.total, { required: true }),
  inputField("credited_cents", "finance-posting-credited", labels.credited_cents),
  inputField("payable_cents", "finance-posting-payable", labels.payable_cents, {
    help: t.payableHint,
  }),
  inputField("due_on", "finance-posting-due", labels.due_on, { type: "date" }),
  inputField("review_note", "finance-posting-note", labels.review_note),
];
const draft = (values: Draft): CostPostingInput => ({ ...initial, ...values });
const validate = (values: Draft) => validateCostPosting(draft(values)).map(({ key }) => key);
const save = async (values: Draft) => {
  const result = await command.run(props.ledger, draft(values), props.previous);
  if (result._tag === "success") emit("done");
};
</script>
<template>
  <FinanceForm
    :title="previous ? t.revise : t.add"
    form-id="finance-posting-form"
    save-id="finance-posting-save"
    :fields="fields"
    :initial="initial"
    :validate="validate"
    :pending="command.pending.value"
    :message="command.message.value"
    @submit="save"
    @cancel="emit('cancel')"
  />
</template>
