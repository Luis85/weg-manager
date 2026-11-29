import { Schema } from "effect";
import { DispatchIssue, OwnerInformationIssue } from "../../domain/outbox";

export class InvalidMessageBundleError extends Schema.TaggedError<InvalidMessageBundleError>()(
  "InvalidMessageBundleError",
  {
    reason: Schema.Literals([
      "occasion",
      "selection",
      "scope",
      "stale",
      "attachment",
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

type OutboxError = InvalidMessageBundleError | InvalidOwnerInformationError | InvalidDispatchError;

export const OUTBOX_ERROR_TAGS = {
  InvalidMessageBundleError: true,
  InvalidOwnerInformationError: true,
  InvalidDispatchError: true,
} satisfies Record<OutboxError["_tag"], true>;
