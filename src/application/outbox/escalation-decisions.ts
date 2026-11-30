import { Clock, Effect, Equal, Result } from "effect";
import { isCalendarDate, recordId, type Frontmatter } from "../../domain/notes";
import {
  assessEscalation,
  escalationDecisionType,
  lastEscalationPause,
  isSameEscalationApproval,
  validEscalationReason,
  validateEscalationPause,
  type EscalationEvidence,
  type EscalationPauseInput,
} from "../../domain/outbox";
import { weekStartOf } from "../../domain/week";
import { IdGenerator, type Note } from "../notes";
import { SettingsService, today } from "../shell";
import type { EscalationCase } from "./escalation-cases";
import { currentDecisionMatter, decisionScopeOf, readBasisFor } from "./escalation-decision-basis";
import {
  escalationDecisionHistory,
  invalidEscalationDecision,
  withEscalationDecisionWrite,
  type DecisionScope,
  type EscalationApprovalBasis,
  type EscalationDecision,
  type ReviewedEscalation,
} from "./escalation-decision-records";
import { appendOutboxSnapshot } from "./snapshot-write";

type ApprovalAction =
  | { readonly action: "weekly_approval"; readonly batch_id: string }
  | { readonly action: "acute_approval"; readonly reason: string };

const newId = (type: "escalation-decision" | "escalation-batch") =>
  IdGenerator.use(({ uuid }) => Effect.map(uuid, (value) => recordId(type, value)));

const appendDecision = (fields: Frontmatter, pending: Map<string, Note>) =>
  Effect.gen(function* () {
    const recorded = yield* Clock.currentTimeMillis;
    const values = escalationDecisionType.parse({
      ...fields,
      recorded_at: new Date(recorded).toISOString(),
    });
    if (Result.isFailure(values)) return yield* Effect.fail(invalidEscalationDecision("scope"));
    return yield* appendOutboxSnapshot({
      type: escalationDecisionType,
      id: yield* newId("escalation-decision"),
      title: values.success.title,
      values: values.success,
      pending,
    });
  });

const sameScope = (a: DecisionScope, b: DecisionScope): boolean =>
  a.communityId === b.communityId && a.matterId === b.matterId;

const sameBasis = (shown: EscalationApprovalBasis, live: EscalationApprovalBasis): boolean =>
  sameScope(shown, live) &&
  shown.weekOf === live.weekOf &&
  shown.stage === live.stage &&
  shown.evidenceDigest === live.evidenceDigest &&
  shown.dispatchId === live.dispatchId;

const shownProposalIsExact = (
  shown: EscalationApprovalBasis,
  live: EscalationApprovalBasis,
  evidence: EscalationEvidence,
): boolean => {
  if (
    !isCalendarDate(shown.assessedOn) ||
    shown.assessedOn < live.weekOf ||
    shown.assessedOn > live.assessedOn
  ) {
    return false;
  }
  const proposal = assessEscalation({ ...evidence, today: shown.assessedOn }, true);
  return (
    proposal.kind === "suggest" &&
    proposal.stage === shown.stage &&
    proposal.suggestedResponseDueOn === shown.suggestedReplyOn
  );
};

const approvalFields = (
  review: ReviewedEscalation,
  scope: DecisionScope,
  change: ApprovalAction,
  previous?: string,
) => ({
  ...change,
  title: review.entry.matter.values.outcome ?? review.entry.matter.fileName,
  community_id: scope.communityId,
  matter_id: scope.matterId,
  week_of: review.basis.weekOf,
  stage: review.basis.stage,
  evidence_digest: review.basis.evidenceDigest,
  dispatch_id: review.basis.dispatchId,
  suggested_reply_on: review.basis.suggestedReplyOn,
  supersedes_id: previous,
});

const checkedReview = (review: ReviewedEscalation, pending: Map<string, Note>) =>
  Effect.gen(function* () {
    if (review.sourceReviewed !== true)
      return yield* Effect.fail(invalidEscalationDecision("unreviewed"));
    const scope = yield* decisionScopeOf(review.entry);
    if (!sameScope(scope, review.basis))
      return yield* Effect.fail(invalidEscalationDecision("scope"));
    const history = yield* escalationDecisionHistory(scope, pending);
    const { basis, evidence } = yield* readBasisFor(review.entry, scope, history);
    const resumeOn = lastEscalationPause(history.history)?.values.resume_on;
    if (resumeOn !== undefined && review.basis.assessedOn < resumeOn) {
      return yield* Effect.fail(invalidEscalationDecision("stale"));
    }
    if (!sameBasis(review.basis, basis) || !shownProposalIsExact(review.basis, basis, evidence)) {
      return yield* Effect.fail(invalidEscalationDecision("stale"));
    }
    return { scope, basis, previous: history.latest };
  });

const sameAction = (previous: EscalationDecision["values"], change: ApprovalAction): boolean => {
  if (previous.action !== change.action) return false;
  return change.action === "weekly_approval"
    ? previous.batch_id === change.batch_id
    : previous.reason === change.reason;
};

const approve = (review: ReviewedEscalation, change: ApprovalAction, pending: Map<string, Note>) =>
  Effect.gen(function* () {
    const { scope, previous, basis } = yield* checkedReview(review, pending);
    if (previous !== undefined && isSameEscalationApproval(previous.values, basis)) {
      if (!sameAction(previous.values, change))
        return yield* Effect.fail(invalidEscalationDecision("stale"));
      return { path: previous.path, frontmatter: previous.frontmatter };
    }
    const matter = yield* currentDecisionMatter(scope);
    if (!Equal.equals(matter.values, review.entry.matter.values)) {
      return yield* Effect.fail(invalidEscalationDecision("stale"));
    }
    return yield* appendDecision(approvalFields(review, scope, change, previous?.id), pending);
  });

const validateBatch = (communityId: string, reviewed: readonly ReviewedEscalation[]): boolean => {
  const ids = new Set(reviewed.map(({ basis }) => basis.matterId));
  return (
    reviewed.length > 0 &&
    ids.size === reviewed.length &&
    reviewed.every(
      ({ entry, basis }) =>
        basis.communityId === communityId &&
        entry.matter.values.community_id === communityId &&
        entry.matter.id === basis.matterId,
    )
  );
};

const reusableBatch = (review: ReviewedEscalation, pending: Map<string, Note>) =>
  Effect.gen(function* () {
    const { latest } = yield* escalationDecisionHistory(review.basis, pending);
    return latest !== undefined &&
      latest.values.action === "weekly_approval" &&
      isSameEscalationApproval(latest.values, review.basis)
      ? latest.values.batch_id
      : undefined;
  }).pipe(Effect.catch(() => Effect.succeed(undefined)));

const batchOf = (reviewed: readonly ReviewedEscalation[], pending: Map<string, Note>) =>
  Effect.gen(function* () {
    const found = yield* Effect.forEach(reviewed, (review) => reusableBatch(review, pending));
    const distinct = [...new Set(found.filter((id) => id !== undefined))];
    const existing = distinct.length === 1 ? distinct[0] : undefined;
    return existing ?? (yield* newId("escalation-batch"));
  });

/** One scoped, local confirmation. Expected per-matter write failures leave other outcomes readable. */
export const approveEscalationBatch = (
  communityId: string,
  reviewed: readonly ReviewedEscalation[],
) =>
  withEscalationDecisionWrite((pending) =>
    Effect.gen(function* () {
      if (!validateBatch(communityId, reviewed))
        return yield* Effect.fail(invalidEscalationDecision("scope"));
      const batch_id = yield* batchOf(reviewed, pending);
      return yield* Effect.forEach(reviewed, (review) =>
        Effect.match(approve(review, { action: "weekly_approval", batch_id }, pending), {
          onSuccess: (note) =>
            ({ matterId: review.basis.matterId, outcome: "approved", note }) as const,
          onFailure: (error) =>
            ({ matterId: review.basis.matterId, outcome: "failed", error }) as const,
        }),
      );
    }),
  );

export const approveAcuteEscalation = (review: ReviewedEscalation, reason: string) =>
  withEscalationDecisionWrite((pending) =>
    Effect.gen(function* () {
      if (!validEscalationReason(reason)) {
        return yield* Effect.fail(
          invalidEscalationDecision("field", [{ key: "reason", code: "reason.required" }]),
        );
      }
      return yield* approve(review, { action: "acute_approval", reason: reason.trim() }, pending);
    }),
  );

/** Pausing is a local decision; it does not alter the promise or any communicated date. */
export const pauseEscalation = (entry: EscalationCase, input: EscalationPauseInput) =>
  withEscalationDecisionWrite((pending) =>
    Effect.gen(function* () {
      const day = yield* today;
      const issues = validateEscalationPause(input, day);
      if (issues.length > 0) return yield* Effect.fail(invalidEscalationDecision("field", issues));
      const scope = yield* decisionScopeOf(entry);
      const matter = yield* currentDecisionMatter(scope);
      const reason = input.reason.trim();
      const { latest } = yield* escalationDecisionHistory(scope, pending);
      if (
        latest?.values.action === "pause" &&
        latest.values.reason === reason &&
        latest.values.resume_on === input.resumeOn
      ) {
        return { path: latest.path, frontmatter: latest.frontmatter };
      }
      const { weekStart } = yield* SettingsService.use((settings) => settings.current);
      return yield* appendDecision(
        {
          action: "pause",
          title: matter.values.outcome ?? entry.matter.fileName,
          community_id: scope.communityId,
          matter_id: scope.matterId,
          week_of: weekStartOf(day, weekStart),
          reason,
          resume_on: input.resumeOn,
          supersedes_id: latest?.id,
        },
        pending,
      );
    }),
  );
