import { Effect } from "effect";
import {
  bankTransactionType,
  costPostingType,
  documentedBalance,
  reviewedAssignment,
  type Assignment,
} from "../../domain/finance";
import type { PartialValues } from "../../domain/notes";
import { relatedMatterProvenance, type readMatterProvenance } from "../matters";
import { chainFor, lineages } from "./lineage";
import { paymentProof } from "./payment-proof";
import { digest, type LiveRecord } from "./storage";

type Posting = LiveRecord<typeof costPostingType.fields>;
type Movement = LiveRecord<typeof bankTransactionType.fields>;
type Scope = NonNullable<Effect.Success<ReturnType<typeof readMatterProvenance>>>;

export type MovementRow = {
  id: string;
  path: string;
  values: PartialValues<typeof bankTransactionType.fields>;
  basis: string;
  assignment: Assignment;
  needsReview: boolean;
  duplicate: boolean;
  superseded: boolean;
  valid: boolean;
  reviewBasis: string;
};
export type PostingRow = {
  id: string;
  path: string;
  values: PartialValues<typeof costPostingType.fields>;
  basis: string;
  previous: boolean;
  valid: boolean;
  revisable: boolean;
  supplierLabel?: string;
  sourceLabel?: string;
  balance: ReturnType<typeof documentedBalance>;
  movements: readonly MovementRow[];
};

const scopedPosting = (note: Posting, scope: Scope | undefined) =>
  Effect.gen(function* () {
    const supplier = scope?.suppliers.find(({ value }) => value === note.values.supplier_id);
    const source = scope?.sources.find(({ value }) => value === note.values.source_id);
    return {
      ...note,
      basis: yield* digest([note.basis, source?.basis, supplier?.label]),
      valid: note.valid && supplier !== undefined && source !== undefined,
      sourceCurrent: source !== undefined && note.values.source_basis === source.basis,
      ...(supplier === undefined ? {} : { supplierLabel: supplier.label }),
      ...(source === undefined ? {} : { sourceLabel: source.label }),
    };
  });
type ScopedPosting = Effect.Success<ReturnType<typeof scopedPosting>>;
const belongsTogether = (row: Posting, parent: Posting) =>
  row.identified &&
  parent.identified &&
  row.values.matter_id === parent.values.matter_id &&
  row.values.supplier_id === parent.values.supplier_id;
const postingGraph = (rows: readonly Posting[]) =>
  lineages(rows, (row) => row.values.supersedes_id, belongsTogether);
type PostingGraph = ReturnType<typeof postingGraph>;

const targetIds = (note: Movement) => note.values.cost_posting_ids ?? [];
// A malformed list still implicates any readable, local target. It cannot certify a balance.
const touches = (note: Movement, ancestors: Set<string>) => {
  const raw = note.frontmatter["cost_posting_ids"];
  if (typeof raw === "string") return ancestors.has(raw);
  return (
    Array.isArray(raw) && raw.some((id: unknown) => typeof id === "string" && ancestors.has(id))
  );
};
const compatibleMovement = (row: Movement, parent: Movement, graph: PostingGraph) =>
  row.identified &&
  parent.identified &&
  targetIds(row).length > 0 &&
  targetIds(row).every((id) =>
    targetIds(parent).some((original) => graph.get(id)?.ancestors.has(original)),
  );
const movementGraph = (rows: readonly Movement[], graph: PostingGraph) =>
  lineages(
    rows,
    (row) => row.values.corrects_id,
    (row, parent) => compatibleMovement(row, parent, graph),
  );

const movementEvidence = (
  row: Movement,
  postings: ReadonlyMap<string, ScopedPosting>,
  scopes: ReadonlyMap<string, Scope>,
) => {
  const linked = targetIds(row).map((id) => postings.get(id));
  if (linked.length === 0 || !linked.every((posting) => posting?.valid === true))
    return { valid: false };
  const sourceId = row.values.source_id;
  if (sourceId === undefined) return { valid: true };
  const source = linked
    .flatMap((posting) => scopes.get(posting?.values.matter_id ?? "")?.sources ?? [])
    .find(({ value }) => value === sourceId);
  return { valid: source !== undefined, proof: source?.basis };
};
const movementDetails = (
  movements: readonly Movement[],
  postings: readonly ScopedPosting[],
  graph: PostingGraph,
  scopes: ReadonlyMap<string, Scope>,
) => {
  const chains = movementGraph(movements, graph);
  const byId = new Map(postings.map((row) => [row.id, row]));
  return Effect.forEach(
    movements,
    (note) =>
      Effect.gen(function* () {
        const chain = chainFor(chains, note.id);
        const evidence = movementEvidence(note, byId, scopes);
        const valid = note.valid && chain.valid && evidence.valid;
        return {
          note,
          superseded: chain.previous,
          valid,
          basis: yield* digest([note.basis, evidence.proof]),
          receiptBasis: evidence.proof,
          chain,
        };
      }),
    { concurrency: 4 },
  );
};
type Details = Effect.Success<ReturnType<typeof movementDetails>>[number];
const currentDescendant = (candidate: ScopedPosting, target: string, graph: PostingGraph) => {
  const chain = chainFor(graph, candidate.id);
  return candidate.sourceCurrent && chain.valid && !chain.previous && chain.ancestors.has(target);
};
const fullReceipt = (prior: Movement, leaf: Details) =>
  leaf.receiptBasis !== undefined &&
  leaf.note.values.receipt_state === "available" &&
  leaf.note.values.amount_cents === prior.values.amount_cents;
const resolvedCollective = (
  prior: Movement,
  leaf: Details,
  postings: readonly ScopedPosting[],
  graph: PostingGraph,
) =>
  Effect.gen(function* () {
    if (!leaf.valid) return false;
    if (leaf.note.values.payment_status === "cancelled") return true;
    const [target] = targetIds(leaf.note);
    if (target === undefined || !fullReceipt(prior, leaf)) return false;
    // A review on a corrected current invoice may reconfirm the complete allocation.
    for (const candidate of postings) {
      if (!currentDescendant(candidate, target, graph)) continue;
      const proof = yield* paymentProof(candidate.basis, leaf.note.values, leaf.receiptBasis);
      const reviewed = reviewedAssignment(leaf.note.values.assignments, candidate.id, proof);
      if (reviewed === "additional" || reviewed === "included") return true;
    }
    return false;
  });

const effectiveCorrections = (
  details: readonly Details[],
  postings: readonly ScopedPosting[],
  graph: PostingGraph,
) =>
  Effect.forEach(details, (entry) =>
    Effect.gen(function* () {
      if (!entry.superseded || targetIds(entry.note).length < 2) return entry;
      const leaves = details.filter(
        (item) => !item.superseded && item.chain.ancestors.has(entry.note.id),
      );
      const [leaf] = leaves;
      if (
        leaf !== undefined &&
        leaves.length === 1 &&
        (yield* resolvedCollective(entry.note, leaf, postings, graph))
      )
        return entry;
      return { ...entry, superseded: false, valid: false };
    }),
  );
const duplicateKey = (row: Movement) =>
  JSON.stringify([row.values.amount_cents, row.values.value_date, row.values.payment_ref]);
const duplicateKeys = (rows: readonly Details[]) => {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const { note, superseded } of rows) {
    if (superseded || note.values.payment_status === "cancelled") continue;
    const key = duplicateKey(note);
    if (seen.has(key)) repeated.add(key);
    seen.add(key);
  }
  return repeated;
};

const movementsFor = (
  posting: ScopedPosting,
  ancestors: Set<string>,
  movements: readonly Details[],
) => {
  const relevant = movements.filter(({ note }) => touches(note, ancestors));
  const duplicates = duplicateKeys(relevant);
  return Effect.forEach(relevant, ({ note, superseded, valid, basis, receiptBasis }) =>
    Effect.gen(function* () {
      const reviewBasis = yield* paymentProof(posting.basis, note.values, receiptBasis);
      const assignment = reviewedAssignment(note.values.assignments, posting.id, reviewBasis);
      return {
        id: note.id,
        path: note.path,
        values: note.values,
        basis,
        superseded,
        valid,
        reviewBasis,
        assignment: assignment ?? "unclear",
        needsReview: assignment === undefined,
        duplicate:
          !superseded &&
          note.values.payment_status !== "cancelled" &&
          duplicates.has(duplicateKey(note)),
      } satisfies MovementRow;
    }),
  );
};
const completeRow = (posting: ScopedPosting, graph: PostingGraph, details: readonly Details[]) =>
  Effect.gen(function* () {
    const chain = chainFor(graph, posting.id);
    const movements = yield* movementsFor(posting, chain.ancestors, details);
    const active = movements.filter((item) => !item.superseded);
    const revisable = posting.identified && chain.valid && posting.values.supplier_id !== undefined;
    const valid = posting.valid && chain.valid && posting.sourceCurrent;
    const trustworthy = valid && active.every((item) => item.valid && !item.duplicate);
    return {
      id: posting.id,
      path: posting.path,
      values: posting.values,
      basis: posting.basis,
      previous: chain.previous,
      valid,
      revisable,
      movements,
      ...(posting.supplierLabel === undefined ? {} : { supplierLabel: posting.supplierLabel }),
      ...(posting.sourceLabel === undefined ? {} : { sourceLabel: posting.sourceLabel }),
      balance: trustworthy
        ? documentedBalance(
            posting.values.payable_cents,
            posting.id,
            posting.basis,
            active.map((item) => ({ ...item.values, expectedBasis: item.reviewBasis })),
          )
        : { state: "unclear" },
    } satisfies PostingRow;
  });

export const projectLedger = (
  scope: Scope,
  postings: readonly Posting[],
  movements: readonly Movement[],
) =>
  Effect.gen(function* () {
    const scopes = yield* relatedMatterProvenance(
      scope,
      new Set(postings.flatMap(({ values }) => values.matter_id ?? [])),
    );
    const enriched = yield* Effect.forEach(
      postings,
      (row) => scopedPosting(row, scopes.get(row.values.matter_id ?? "")),
      { concurrency: 4 },
    );
    const graph = postingGraph(enriched);
    const details = yield* movementDetails(movements, enriched, graph, scopes);
    const effective = yield* effectiveCorrections(details, enriched, graph);
    const rows = yield* Effect.forEach(enriched, (row) => completeRow(row, graph, effective));
    return {
      matterId: scope.matter.id,
      communityId: scope.communityId,
      matterLabel: scope.matter.values.outcome ?? scope.matter.path,
      watchedPaths: [
        ...new Set([
          scope.matter.path,
          ...[...scopes.values()].flatMap((item) => item.sources.map((source) => source.path)),
          ...enriched.map((row) => row.path),
          ...movements.map((note) => note.path),
        ]),
      ],
      suppliers: scope.suppliers,
      sources: scope.sources,
      postings: rows
        .filter((row) => row.values.matter_id === scope.matter.id)
        .toSorted((a, b) => Number(a.previous) - Number(b.previous)),
      relatedPostings: rows
        .filter((row) => row.valid && !row.previous)
        .map((row) => ({
          value: row.id,
          label: [
            scopes.get(row.values.matter_id ?? "")?.matter.values.outcome,
            row.values.invoice_number,
            row.values.version,
            row.supplierLabel,
          ]
            .filter(Boolean)
            .join(" · "),
          basis: row.basis,
        })),
    };
  });
export type InvoiceLedger = Effect.Success<ReturnType<typeof projectLedger>>;
