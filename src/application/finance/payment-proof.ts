import type { bankTransactionType } from "../../domain/finance";
import type { PartialValues, RecordValues } from "../../domain/notes";
import { digest } from "./storage";

type Fields = typeof bankTransactionType.fields;
type Facts = PartialValues<Fields> | RecordValues<Fields>;

/** Replacing transaction facts or the linked receipt invalidates the signed assignment. */
export const paymentProof = (basis: string, values: Facts, receiptBasis?: string) =>
  digest([
    basis,
    values.community_id,
    values.cost_posting_ids,
    values.amount_cents,
    values.value_date,
    values.payment_status,
    values.payment_ref,
    values.source_id,
    receiptBasis,
  ]);
