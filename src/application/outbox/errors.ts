import { Schema } from "effect";
import {
  DispatchIssue,
  EscalationAssignmentIssue,
  EscalationDecisionIssue,
  OwnerInformationIssue,
} from "../../domain/outbox";

export class InvalidMessageBundleError extends Schema.TaggedError<InvalidMessageBundleError>()(
  "InvalidMessageBundleError",
  {
    reason: Schema.Literals([
      "occasion",
      "selection",
      "scope",
      "stale",
      "attachment",
      "disclosure",
      "missing-text",
    ]),
  },
) {}

export class InvalidOwnerInformationError extends Schema.TaggedError<InvalidOwnerInformationError>()(
  "InvalidOwnerInformationError",
  {
    reason: Schema.Literals(["field", "scope", "attachment", "stale", "incomplete", "unreviewed"]),
    issues: Schema.Array(OwnerInformationIssue),
  },
) {}

export class InvalidDispatchError extends Schema.TaggedError<InvalidDispatchError>()(
  "InvalidDispatchError",
  {
    reason: Schema.Literals(["field", "scope", "stale", "unreviewed", "attachment", "duplicate"]),
    issues: Schema.Array(DispatchIssue),
  },
) {}

export class InvalidEscalationAssignmentError extends Schema.TaggedError<InvalidEscalationAssignmentError>()(
  "InvalidEscalationAssignmentError",
  {
    reason: Schema.Literals(["field", "scope", "stale", "duplicate"]),
    issues: Schema.Array(EscalationAssignmentIssue),
  },
) {}

export class InvalidEscalationDecisionError extends Schema.TaggedError<InvalidEscalationDecisionError>()(
  "InvalidEscalationDecisionError",
  {
    reason: Schema.Literals(["field", "scope", "stale", "ineligible", "unreviewed", "paused"]),
    issues: Schema.Array(EscalationDecisionIssue),
  },
) {}

export class InvalidOutputError extends Schema.TaggedError<InvalidOutputError>()(
  "InvalidOutputError",
  {
    reason: Schema.Literals(["selection", "scope", "stale", "unreviewed", "attachment"]),
  },
) {}

type OutboxError =
  | InvalidMessageBundleError
  | InvalidOwnerInformationError
  | InvalidDispatchError
  | InvalidEscalationAssignmentError
  | InvalidEscalationDecisionError
  | InvalidOutputError;

export const OUTBOX_ERROR_TAGS = {
  InvalidMessageBundleError: true,
  InvalidOwnerInformationError: true,
  InvalidDispatchError: true,
  InvalidEscalationAssignmentError: true,
  InvalidEscalationDecisionError: true,
  InvalidOutputError: true,
} satisfies Record<OutboxError["_tag"], true>;
