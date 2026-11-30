import { Schema } from "effect";
import { DecisionCardIssue, HandoverIssue } from "../../domain/week";

/**
 * The week note changed outside the plugin since the briefing text was loaded: nothing was
 * written, so the other edit is not lost. The user opens the briefing again and edits the text
 * as it is now.
 */
export class WeekChangedError extends Schema.TaggedError<WeekChangedError>()(
  "WeekChangedError",
  {},
) {}

/** Every expected failure of the week module. Each needs a text in its describer. */
export class InvalidDecisionCardError extends Schema.TaggedError<InvalidDecisionCardError>()(
  "InvalidDecisionCardError",
  { issues: Schema.Array(DecisionCardIssue) },
) {}

export class DecisionCardDuplicateError extends Schema.TaggedError<DecisionCardDuplicateError>()(
  "DecisionCardDuplicateError",
  {},
) {}

export class DecisionCardUnavailableError extends Schema.TaggedError<DecisionCardUnavailableError>()(
  "DecisionCardUnavailableError",
  {},
) {}

export class DecisionCardAssociationError extends Schema.TaggedError<DecisionCardAssociationError>()(
  "DecisionCardAssociationError",
  {},
) {}

/** The card or selected option changed after the user opened it. */
export class DecisionCardChangedError extends Schema.TaggedError<DecisionCardChangedError>()(
  "DecisionCardChangedError",
  {},
) {}

/** No work was written for the invalid part of this request. */
export class InvalidDecisionFollowUpError extends Schema.TaggedError<InvalidDecisionFollowUpError>()(
  "InvalidDecisionFollowUpError",
  { reason: Schema.Literals(["confirmation", "recipient", "message", "duplicate"]) },
) {}

export class InvalidHandoverError extends Schema.TaggedError<InvalidHandoverError>()(
  "InvalidHandoverError",
  { reason: Schema.Literals(["field", "scope", "stale"]), issues: Schema.Array(HandoverIssue) },
) {}

export type WeekError =
  | InvalidHandoverError
  | InvalidDecisionFollowUpError
  | DecisionCardChangedError
  | DecisionCardAssociationError
  | WeekChangedError
  | InvalidDecisionCardError
  | DecisionCardDuplicateError
  | DecisionCardUnavailableError;

/** One key per member of `WeekError`; typecheck fails while one is missing or extra. */
export const WEEK_ERROR_TAG_KEYS = {
  WeekChangedError: true,
  InvalidDecisionFollowUpError: true,
  InvalidDecisionCardError: true,
  DecisionCardDuplicateError: true,
  DecisionCardUnavailableError: true,
  DecisionCardAssociationError: true,
  DecisionCardChangedError: true,
  InvalidHandoverError: true,
} satisfies Record<WeekError["_tag"], true>;
