import { Schema } from "effect";
import { OwnerInformationIssue } from "../../domain/outbox";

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

type OutboxError = InvalidMessageBundleError | InvalidOwnerInformationError;

export const OUTBOX_ERROR_TAGS = {
  InvalidMessageBundleError: true,
  InvalidOwnerInformationError: true,
} satisfies Record<OutboxError["_tag"], true>;
