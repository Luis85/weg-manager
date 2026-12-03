<script setup lang="ts">
import type { InvoiceLedger } from "../../../application/finance";
import type { EntryAction } from "../form-fields";
import PostingForm from "./PostingForm.vue";
import MovementForm from "./MovementForm.vue";
import PaymentReview from "./PaymentReview.vue";

defineProps<{ ledger: InvoiceLedger; action: EntryAction }>();
const emit = defineEmits<{ done: []; cancel: [] }>();
</script>
<template>
  <PostingForm
    v-if="action.kind === 'posting'"
    :ledger="ledger"
    :previous="action.previous"
    @done="emit('done')"
    @cancel="emit('cancel')"
  />
  <MovementForm
    v-else-if="action.kind === 'payment'"
    :ledger="ledger"
    :posting="action.posting"
    :correction="action.correction"
    @done="emit('done')"
    @cancel="emit('cancel')"
  />
  <MovementForm
    v-else-if="action.kind === 'resolve'"
    resolve
    :ledger="ledger"
    :posting="action.posting"
    :correction="action.movement"
    @done="emit('done')"
    @cancel="emit('cancel')"
  />
  <PaymentReview
    v-else
    :ledger="ledger"
    :posting="action.posting"
    :movement="action.movement"
    :cancelling="action.kind === 'cancel'"
    @done="emit('done')"
    @cancel="emit('cancel')"
  />
</template>
