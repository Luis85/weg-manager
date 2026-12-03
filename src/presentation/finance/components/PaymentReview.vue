<script setup lang="ts">
import {
  cancelBankTransaction,
  reviewBankTransaction,
  type InvoiceLedger,
  type MovementRow,
  type PostingRow,
} from "../../../application/finance";
import { ASSIGNMENTS } from "../../../domain/finance";
import { useCommand, useMessages } from "../../shell";
import { enumOptions, inputField, type Draft } from "../form-fields";
import FinanceForm from "./FinanceForm.vue";

const props = defineProps<{
  ledger: InvoiceLedger;
  posting: PostingRow;
  movement: MovementRow;
  cancelling: boolean;
}>();
const emit = defineEmits<{ done: []; cancel: [] }>();
const t = useMessages().finance;
const cancelEntry = useCommand(cancelBankTransaction);
const review = useCommand(reviewBankTransaction);
const command = props.cancelling ? cancelEntry : review;
const options = [{ value: "", label: t.choose }, ...enumOptions(t.assignments)];
const fields = props.cancelling
  ? []
  : [
      inputField("assignment", "finance-review-assignment", t.fields.assignment, {
        options,
        required: true,
      }),
    ];
const getAssignment = (values: Draft) =>
  ASSIGNMENTS.find((entry) => entry === values["assignment"]);
const validate = (values: Draft) =>
  !props.cancelling && getAssignment(values) === undefined ? ["assignment"] : [];
const save = async (values: Draft) => {
  const { ledger, posting, movement } = props;
  const assignment = getAssignment(values);
  if (!props.cancelling && assignment === undefined) return;
  const result = props.cancelling
    ? await cancelEntry.run(ledger, posting, movement)
    : await review.run(ledger, posting, movement, assignment ?? "unclear");
  if (result._tag === "success") emit("done");
};
const amount = props.movement.values.amount_cents;
</script>
<template>
  <FinanceForm
    :title="cancelling ? t.cancelQuestion : t.review"
    form-id="finance-review-form"
    save-id="finance-review-save"
    :save-label="cancelling ? t.cancelPayment : t.saveReview"
    :fields="fields"
    :initial="{ assignment: '' }"
    :validate="validate"
    :pending="command.pending.value"
    :message="command.message.value"
    @submit="save"
    @cancel="emit('cancel')"
  >
    <p class="wm:text-sm">{{ posting.values.invoice_number }} · {{ posting.values.version }}</p>
    <p class="wm:text-sm">
      {{ amount === undefined ? t.unknown : t.amount(amount) }} ·
      {{ movement.values.payment_ref ?? movement.values.value_date ?? t.unknown }}
    </p>
  </FinanceForm>
</template>
