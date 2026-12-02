import { Schema } from "effect";
import {
  date,
  defineNoteType,
  draftValues,
  lineOfText,
  list,
  number,
  reference,
  references,
  required,
  text,
  type FormInput,
} from "../notes";
import { validAssignmentHistory } from "./assignments";

export const INVOICE_KINDS = ["single", "instalment", "final"] as const;
export const PAYMENT_STATUSES = [
  "prepared",
  "reported_initiated",
  "reported_paid",
  "cancelled",
] as const;
export const RECEIPT_STATES = ["missing", "available"] as const;

const nonnegativeCents = number({
  schema: Schema.Finite.check(
    Schema.makeFilter((value) => Number.isSafeInteger(value) && value >= 0),
  ),
});
const signedCents = number({
  schema: Schema.Finite.check(
    Schema.makeFilter((value) => Number.isSafeInteger(value) && value !== 0),
  ),
});
const label = text({ schema: lineOfText(160) });
const postingIds = references("cost-posting");

/** EUR text is converted by its digits, avoiding floating-point multiplication and rounding. */
const euroCents = (input: string) => {
  const value = input.trim();
  if (value === "") return undefined;
  const match = /^([+-]?)(\d+)(?:[.,](\d{1,2}))?$/u.exec(value);
  if (match === null) return Number.NaN;
  return Number(`${match[1]}${match[2]}${(match[3] ?? "").padEnd(2, "0")}`);
};

/** Decimal representation for EUR inputs and Intl formatting, exact even for large cent values. */
export const euroText = (cents: number): `${number}` => {
  const digits = String(Math.abs(cents)).padStart(3, "0");
  return `${cents < 0 ? "-" : ""}${digits.slice(0, -2)}.${digits.slice(-2)}` as `${number}`;
};

export const costPostingType = defineNoteType({
  type: "cost-posting",
  version: 1,
  folder: "Kostenbuchungen",
  fields: {
    paying_community_id: required(reference("community")),
    matter_id: required(reference("matter")),
    supplier_id: required(reference("contact")),
    source_id: required(reference("source")),
    source_basis: text({ schema: Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/u)) }),
    invoice_number: required(label),
    posted_on: required(date()),
    version: required(label),
    invoice_kind: required(text({ schema: Schema.Literals(INVOICE_KINDS) })),
    amount_cents: required(nonnegativeCents),
    credited_cents: nonnegativeCents,
    payable_cents: nonnegativeCents,
    due_on: date(),
    review_note: text({ schema: Schema.String.check(Schema.isMaxLength(2000)) }),
    supersedes_id: reference("cost-posting"),
  },
  migrations: {},
});

export const bankTransactionType = defineNoteType({
  type: "bank-transaction",
  version: 1,
  folder: "Kontobewegungen",
  fields: {
    community_id: required(reference("community")),
    cost_posting_ids: required({
      ...postingIds,
      schema: postingIds.schema.check(
        Schema.makeFilter((ids) => ids.length > 0 && ids.length === new Set(ids).size),
      ),
    }),
    amount_cents: required(signedCents),
    payment_status: required(text({ schema: Schema.Literals(PAYMENT_STATUSES) })),
    value_date: date(),
    receipt_state: required(text({ schema: Schema.Literals(RECEIPT_STATES) })),
    source_id: reference("source"),
    payment_ref: label,
    corrects_id: reference("bank-transaction"),
    assignments: list({
      schema: Schema.Array(Schema.String).check(Schema.makeFilter(validAssignmentHistory)),
    }),
  },
  migrations: {},
});

type PostingFields = typeof costPostingType.fields;
type MovementFields = typeof bankTransactionType.fields;
type EuroFields = "amount_cents" | "credited_cents" | "payable_cents";
export type CostPostingInput = Omit<FormInput<PostingFields>, EuroFields | "source_basis"> &
  Readonly<Record<EuroFields, string>>;
export type BankTransactionInput = Omit<FormInput<MovementFields>, "amount_cents"> & {
  readonly amount_cents: string;
};

export const costPostingValues = (input: CostPostingInput) =>
  draftValues(costPostingType, {
    ...input,
    source_basis: "",
    amount_cents: euroCents(input.amount_cents),
    credited_cents: euroCents(input.credited_cents),
    payable_cents: euroCents(input.payable_cents),
  });

export const bankTransactionValues = (input: BankTransactionInput) =>
  draftValues(bankTransactionType, { ...input, amount_cents: euroCents(input.amount_cents) });

export const validateCostPosting = (input: CostPostingInput) =>
  costPostingType.check(costPostingValues(input));

export const validateBankTransaction = (input: BankTransactionInput) => {
  const values = bankTransactionValues(input);
  const issues = bankTransactionType.check(values);
  return values.payment_status === "reported_paid" && values.value_date === undefined
    ? [...issues, { key: "value_date", code: "paid.date-required" } as const]
    : issues;
};
