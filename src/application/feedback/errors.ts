import { Schema } from "effect";
import { ProductFeedbackFieldIssue } from "../../domain/feedback";

export class InvalidProductFeedbackError extends Schema.TaggedError<InvalidProductFeedbackError>()(
  "InvalidProductFeedbackError",
  { issues: Schema.Array(ProductFeedbackFieldIssue) },
) {}

export class InvalidReassessmentError extends Schema.TaggedError<InvalidReassessmentError>()(
  "InvalidReassessmentError",
  { reason: Schema.Literals(["field", "history"]) },
) {}

export class InvalidFeedbackHandoffError extends Schema.TaggedError<InvalidFeedbackHandoffError>()(
  "InvalidFeedbackHandoffError",
  { reason: Schema.Literals(["draft", "unreviewed"]) },
) {}

export type FeedbackError =
  InvalidProductFeedbackError | InvalidReassessmentError | InvalidFeedbackHandoffError;

export const FEEDBACK_ERROR_TAGS = {
  InvalidProductFeedbackError: true,
  InvalidReassessmentError: true,
  InvalidFeedbackHandoffError: true,
} satisfies Record<FeedbackError["_tag"], true>;
