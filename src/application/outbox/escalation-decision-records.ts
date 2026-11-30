import { Context, Effect, Layer, Semaphore } from "effect";
import { isCalendarDate, parseSchemaMarker } from "../../domain/notes";
import {
  assessEscalation,
  escalationDecisionType,
  isActiveEscalationPause,
  isSameEscalationApproval,
  latestEscalationDecision,
  type EscalationDecisionFields,
  type EscalationDecisionIssue,
  type EscalationProposalStage,
} from "../../domain/outbox";
import type { CalendarDay } from "../../domain/shell";
import { addDays } from "../../domain/week";
import { defineRecords, NoteStore, type Note, type RecordRow } from "../notes";
import type { EscalationCase } from "./escalation-cases";
import { InvalidEscalationDecisionError } from "./errors";
import { readLiveRecord } from "./live-records";

export type EscalationDecision = RecordRow<EscalationDecisionFields>;

export type EscalationApprovalBasis = {
  readonly matterId: string;
  readonly communityId: string;
  readonly weekOf: CalendarDay;
  readonly assessedOn: CalendarDay;
  readonly stage: EscalationProposalStage;
  readonly evidenceDigest: string;
  readonly dispatchId?: string | undefined;
  readonly suggestedReplyOn?: CalendarDay | undefined;
};

export type ReviewedEscalation = {
  readonly entry: EscalationCase;
  readonly basis: EscalationApprovalBasis;
  readonly sourceReviewed: boolean;
};

export type DecisionScope = Pick<EscalationApprovalBasis, "matterId" | "communityId">;

const definitions = defineRecords({
  type: escalationDecisionType,
  title: "title",
  fallbackName: (values) => values.matter_id,
  log: "escalation-decision",
});

export const escalationDecisionList = definitions.list;
export const escalationDecisionListChanges = definitions.changes;

class DecisionWrites extends Context.Service<
  DecisionWrites,
  { readonly lock: Semaphore.Semaphore; readonly pending: Map<string, Note> }
>()("weg-manager/application/EscalationDecisionWrites") {}

export const escalationDecisionWritesLayer = Layer.effect(
  DecisionWrites,
  Effect.map(Semaphore.make(1), (lock) => ({ lock, pending: new Map() })),
);

export const withEscalationDecisionWrite = <A, E, R>(
  use: (pending: Map<string, Note>) => Effect.Effect<A, E, R>,
) => DecisionWrites.use(({ lock, pending }) => lock.withPermit(use(pending)));

export const invalidEscalationDecision = (
  reason: InvalidEscalationDecisionError["reason"],
  issues: readonly EscalationDecisionIssue[] = [],
) => new InvalidEscalationDecisionError({ reason, issues });

const inScope = (note: Note, scope: DecisionScope): boolean => {
  const marker = parseSchemaMarker(note.frontmatter["schema"]);
  return (
    marker.kind === "record" &&
    marker.type === escalationDecisionType.type &&
    note.frontmatter["community_id"] === scope.communityId &&
    note.frontmatter["matter_id"] === scope.matterId
  );
};

const liveDecision = (note: Note, scope: DecisionScope) =>
  Effect.gen(function* () {
    const id = note.frontmatter["id"];
    if (typeof id !== "string") return yield* Effect.fail(invalidEscalationDecision("stale"));
    const actual = yield* readLiveRecord(escalationDecisionType, { path: note.path, id }).pipe(
      Effect.catchTags({
        InvalidMessageBundleError: () => Effect.fail(invalidEscalationDecision("stale")),
        NoteNotFoundError: () => Effect.fail(invalidEscalationDecision("stale")),
      }),
    );
    if (!inScope(actual, scope) || actual.issues.length > 0) {
      return yield* Effect.fail(invalidEscalationDecision("stale"));
    }
    return actual;
  });

export const escalationDecisionHistory = (scope: DecisionScope, pending: Map<string, Note>) =>
  Effect.gen(function* () {
    const store = yield* NoteStore;
    const seen = (yield* store.list).filter((note) => inScope(note, scope));
    const indexed = new Set(seen.map((note) => note.frontmatter["id"]));
    const unindexed = [...pending.values()].filter(
      (note) => inScope(note, scope) && !indexed.has(note.frontmatter["id"]),
    );
    const history = yield* Effect.forEach([...seen, ...unindexed], (note) =>
      liveDecision(note, scope),
    );
    for (const note of seen) {
      const id = note.frontmatter["id"];
      if (typeof id === "string") pending.delete(id);
    }
    const latest = latestEscalationDecision(history);
    if (history.length > 0 && latest === undefined) {
      return yield* Effect.fail(invalidEscalationDecision("stale"));
    }
    return { history, latest };
  });

type DecisionStatus = {
  readonly kind: "unreviewed" | "review-required" | "paused" | "approved";
  readonly decision?: EscalationDecision;
  readonly resumeOn?: CalendarDay | undefined;
};

const applicableBasis = (basis: EscalationApprovalBasis, entry: EscalationCase): boolean => {
  if (basis.matterId !== entry.matter.id || basis.communityId !== entry.matter.values.community_id)
    return false;
  const day = entry.evidence.today;
  if (!isCalendarDate(basis.weekOf) || day < basis.weekOf || day >= addDays(basis.weekOf, 7))
    return false;
  const proposal = assessEscalation(entry.evidence, true);
  return proposal.kind === "suggest" && proposal.stage === basis.stage;
};

export const escalationDecisionState = (
  entry: EscalationCase,
  decisions: readonly EscalationDecision[],
  basis?: EscalationApprovalBasis,
): DecisionStatus => {
  const { id, values } = entry.matter;
  const forMatter = decisions.filter(
    (row) => row.values.matter_id === id && row.values.community_id === values.community_id,
  );
  if (forMatter.length === 0) return { kind: "unreviewed" };
  const previous = latestEscalationDecision(forMatter);
  if (previous === undefined) return { kind: "review-required" };
  if (isActiveEscalationPause(previous.values, entry.evidence.today)) {
    return { kind: "paused", decision: previous, resumeOn: previous.values.resume_on };
  }
  const approved =
    basis !== undefined &&
    previous.editable &&
    applicableBasis(basis, entry) &&
    isSameEscalationApproval(previous.values, basis);
  return { kind: approved ? "approved" : "review-required", decision: previous };
};
