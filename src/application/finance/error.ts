import { Schema } from "effect";

export class InvalidInvoiceLedgerError extends Schema.TaggedError<InvalidInvoiceLedgerError>()(
  "InvalidInvoiceLedgerError",
  { reason: Schema.Literals(["field", "scope", "stale", "revision", "assignment"]) },
) {}

export const invalidLedger = (reason: InvalidInvoiceLedgerError["reason"]) =>
  new InvalidInvoiceLedgerError({ reason });
