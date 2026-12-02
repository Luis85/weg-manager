import { Effect, Equal, Result } from "effect";
import {
  assignmentEntry,
  bankTransactionType,
  bankTransactionValues,
  costPostingType,
  costPostingValues,
  validateBankTransaction,
  type Assignment,
  type BankTransactionInput,
  type CostPostingInput,
} from "../../domain/finance";
import type { Frontmatter } from "../../domain/notes";
import { withOriginalRetentionPermit } from "../matters";
import { NoteStore } from "../notes";
import { invalidLedger } from "./error";
import { liveLedger } from "./ledger";
import type { InvoiceLedger, MovementRow, PostingRow } from "./projection";
import { paymentProof } from "./payment-proof";
import { saveNew, withLedger } from "./storage";

type Pending = Parameters<typeof liveLedger>[1];
const withCurrent = <A, E, R>(
  shown: InvoiceLedger,
  work: (live: InvoiceLedger, pending: Pending) => Effect.Effect<A, E, R>,
) =>
  withOriginalRetentionPermit(
    withLedger((pending) =>
      Effect.gen(function* () {
        const live = yield* liveLedger(shown.matterId, pending);
        if (live.communityId !== shown.communityId)
          return yield* Effect.fail(invalidLedger("stale"));
        return yield* work(live, pending);
      }),
    ),
  );

const proofMatches = (id: string, shown: InvoiceLedger, live: InvoiceLedger) => {
  const current = live.sources.find((source) => source.value === id);
  if (current === undefined) return Effect.fail(invalidLedger("scope"));
  return shown.sources.some((source) => source.value === id && source.basis === current.basis)
    ? Effect.succeed(current.basis)
    : Effect.fail(invalidLedger("stale"));
};
const currentPosting = (live: InvoiceLedger, shown: PostingRow) => {
  const row = live.postings.find((item) => item.id === shown.id);
  return row?.valid === true && !row.previous && row.basis === shown.basis
    ? Effect.succeed(row)
    : Effect.fail(invalidLedger("stale"));
};

const checkPredecessor = (
  previous: PostingRow | undefined,
  live: InvoiceLedger,
  input: CostPostingInput,
) => {
  if (previous === undefined) return Effect.void;
  const old = live.postings.find((row) => row.id === previous.id);
  if (old?.revisable !== true || old.previous || old.basis !== previous.basis)
    return Effect.fail(invalidLedger("stale"));
  if (old.values.supplier_id !== input.supplier_id || old.values.version === input.version.trim())
    return Effect.fail(invalidLedger("revision"));
  return Effect.void;
};

const unseenInvoice = (shown: InvoiceLedger, live: InvoiceLedger, input: CostPostingInput) => {
  const known = new Set(shown.postings.map(({ id }) => id));
  return live.postings.some(
    ({ id, values }) =>
      !known.has(id) &&
      values.supplier_id === input.supplier_id &&
      values.source_id === input.source_id &&
      values.invoice_number === input.invoice_number.trim() &&
      values.version === input.version.trim(),
  );
};

/** Separate immutable document basis. Old payment reviews remain attached to their own version. */
export const createCostPosting = (
  shown: InvoiceLedger,
  input: CostPostingInput,
  predecessor?: PostingRow,
) =>
  withCurrent(shown, (live, pending) =>
    Effect.gen(function* () {
      const sourceBasis = yield* proofMatches(input.source_id, shown, live);
      if (unseenInvoice(shown, live, input)) return yield* Effect.fail(invalidLedger("stale"));
      if (!live.suppliers.some(({ value }) => value === input.supplier_id))
        return yield* Effect.fail(invalidLedger("scope"));
      yield* checkPredecessor(predecessor, live, input);
      const draft = costPostingValues({
        ...input,
        paying_community_id: live.communityId,
        matter_id: live.matterId,
        supersedes_id: predecessor?.id ?? "",
      });
      const values = yield* Effect.fromResult(
        Result.mapError(costPostingType.parse({ ...draft, source_basis: sourceBasis }), () =>
          invalidLedger("field"),
        ),
      );
      return yield* saveNew(
        pending,
        costPostingType,
        values,
        [values.invoice_number, values.version].join(" "),
        live.communityId,
      );
    }),
  );

const transactionName = (v: {
  value_date?: string | undefined;
  payment_ref?: string | undefined;
  payment_status: string;
}) => v.payment_ref ?? [v.value_date, v.payment_status].filter(Boolean).join(" ");

const requireTarget = (id: string, shown: InvoiceLedger, live: InvoiceLedger) => {
  const option = shown.relatedPostings.find((item) => item.value === id);
  const current = live.relatedPostings.find((item) => item.value === id);
  if (current === undefined) return Effect.fail(invalidLedger("scope"));
  return current.basis === option?.basis
    ? Effect.succeed(current)
    : Effect.fail(invalidLedger("stale"));
};
const checkPaymentProof = (
  input: BankTransactionInput,
  shown: InvoiceLedger,
  live: InvoiceLedger,
) =>
  input.source_id === "" ? Effect.succeed(undefined) : proofMatches(input.source_id, shown, live);

const bankValues = (input: BankTransactionInput) =>
  validateBankTransaction(input).length > 0
    ? Effect.fail(invalidLedger("field"))
    : Effect.fromResult(
        Result.mapError(bankTransactionType.parse(bankTransactionValues(input)), () =>
          invalidLedger("field"),
        ),
      );

const movementStamp = (rows: readonly MovementRow[]) =>
  rows.map(({ id, basis }) => [id, basis]).toSorted(([a], [b]) => (a ?? "").localeCompare(b ?? ""));

export const recordBankTransaction = (
  shown: InvoiceLedger,
  posting: PostingRow,
  input: BankTransactionInput,
  assignment: Assignment,
  otherPostingIds: readonly string[] = [],
) =>
  withCurrent(shown, (live, pending) =>
    Effect.gen(function* () {
      const current = yield* currentPosting(live, posting);
      if (!Equal.equals(movementStamp(current.movements), movementStamp(posting.movements)))
        return yield* Effect.fail(invalidLedger("stale"));
      if (input.payment_status === "cancelled") return yield* Effect.fail(invalidLedger("field"));
      const receipt = yield* checkPaymentProof(input, shown, live);
      const ids = [current.id, ...otherPostingIds];
      if (new Set(ids).size !== ids.length) return yield* Effect.fail(invalidLedger("assignment"));
      const targets = yield* Effect.forEach(ids, (id) => requireTarget(id, shown, live));
      const values = yield* bankValues({
        ...input,
        community_id: live.communityId,
        cost_posting_ids: ids,
        assignments: [],
        corrects_id: "",
      });
      const assignments = yield* Effect.forEach(targets, (target) =>
        Effect.map(paymentProof(target.basis, values, receipt), (proof) =>
          assignmentEntry(target.value, proof, ids.length > 1 ? "unclear" : assignment),
        ),
      );
      return yield* saveNew(
        pending,
        bankTransactionType,
        { ...values, assignments },
        transactionName(values),
        live.communityId,
      );
    }),
  );

const currentMovement = (posting: PostingRow, shown: MovementRow) => {
  const row = posting.movements.find((item) => item.id === shown.id);
  return row?.valid === true &&
    !row.superseded &&
    row.basis === shown.basis &&
    row.values.payment_status !== "cancelled"
    ? Effect.succeed(row)
    : Effect.fail(invalidLedger("stale"));
};

const updateAssignment = (
  note: Frontmatter,
  row: MovementRow,
  posting: PostingRow,
  assignment: Assignment,
) => {
  const decoded = bankTransactionType.decode({ frontmatter: note, path: row.path });
  if (
    decoded.kind !== "editable" ||
    decoded.id !== row.id ||
    decoded.issues.length > 0 ||
    !Equal.equals(decoded.values, row.values)
  ) {
    return Result.fail(invalidLedger("stale"));
  }
  const assignments = [
    ...(row.values.assignments ?? []),
    assignmentEntry(posting.id, row.reviewBasis, assignment),
  ];
  return Result.succeed({ set: { assignments } });
};
export const reviewBankTransaction = (
  shown: InvoiceLedger,
  posting: PostingRow,
  movement: MovementRow,
  assignment: Assignment,
) =>
  withCurrent(shown, (live) =>
    Effect.gen(function* () {
      const current = yield* currentPosting(live, posting);
      const row = yield* currentMovement(current, movement);
      if (row.values.cost_posting_ids?.length !== 1)
        return yield* Effect.fail(invalidLedger("assignment"));
      return yield* NoteStore.use((store) =>
        store.update(row.path, (raw) => updateAssignment(raw, row, current, assignment)),
      );
    }),
  );

export const correctBankTransaction = (
  shown: InvoiceLedger,
  posting: PostingRow,
  movement: MovementRow,
  input: BankTransactionInput,
  assignment: Assignment,
) =>
  withCurrent(shown, (live, pending) =>
    Effect.gen(function* () {
      const current = yield* currentPosting(live, posting);
      const old = yield* currentMovement(current, movement);
      if (input.payment_status === "cancelled") return yield* Effect.fail(invalidLedger("field"));
      const receipt = yield* checkPaymentProof(input, shown, live);
      const values = yield* bankValues({
        ...input,
        community_id: live.communityId,
        cost_posting_ids: [current.id],
        corrects_id: old.id,
        assignments: [],
      });
      const resolvesCollective = (old.values.cost_posting_ids?.length ?? 0) > 1;
      const proven =
        receipt !== undefined &&
        values.receipt_state === "available" &&
        values.amount_cents === old.values.amount_cents;
      if (resolvesCollective && (!proven || assignment === "unclear"))
        return yield* Effect.fail(invalidLedger("assignment"));
      const proof = yield* paymentProof(current.basis, values, receipt);
      const assignments = [assignmentEntry(current.id, proof, assignment)];
      return yield* saveNew(
        pending,
        bankTransactionType,
        { ...values, assignments },
        transactionName(values),
        live.communityId,
      );
    }),
  );

export const cancelBankTransaction = (
  shown: InvoiceLedger,
  posting: PostingRow,
  movement: MovementRow,
) =>
  withCurrent(shown, (live, pending) =>
    Effect.gen(function* () {
      const current = yield* currentPosting(live, posting);
      const old = yield* currentMovement(current, movement);
      const cancelled = { ...old.values, payment_status: "cancelled", corrects_id: old.id };
      const values = yield* Effect.fromResult(
        Result.mapError(bankTransactionType.parse(cancelled), () => invalidLedger("field")),
      );
      return yield* saveNew(
        pending,
        bankTransactionType,
        values,
        transactionName(values),
        live.communityId,
      );
    }),
  );
