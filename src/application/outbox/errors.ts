import { Schema } from "effect";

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

export const OUTBOX_ERROR_TAGS = {
  InvalidMessageBundleError: true,
} satisfies Record<InvalidMessageBundleError["_tag"], true>;
