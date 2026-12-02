import type { UserMessage } from "../shell";
import type { MattersError } from "./errors";
import type { MattersCatalog } from "./i18n/catalog";

const matterErrorDetails = {
  InvalidMatterError: "invalid",
  InvalidHistoryEntryError: "invalidEntry",
  InvalidStatusChangeError: "invalidStatusChange",
  InvalidDueChangeError: "invalidDueChange",
  InvalidSplitError: "invalidSplit",
  InvalidMergeError: "invalidMerge",
} as const;

/** The text of a matters error; the form shows each issue at its field, this is the summary. */
export const describeMattersError = (
  error: MattersError,
  messages: MattersCatalog,
): UserMessage => {
  if (error._tag === "InvalidTodoError") return { severity: "warning", ...messages.todos.error };
  if (error._tag === "InvalidSourceError")
    return { severity: "warning", ...messages.sources.error };
  if (error._tag === "SourceCaptureRecoveryError")
    return { severity: "warning", ...messages.sources.recovery.errors[error.reason] };
  if (error._tag === "InvalidSourceClassificationError")
    return { severity: "warning", ...messages.sources.classification.errors[error.reason] };
  if (error._tag === "InvalidRetentionDecisionError")
    return { severity: "warning", ...messages.privateContent.errors[error.reason] };
  if (error._tag === "InvalidReactionError")
    return { severity: "warning", ...messages.reactions.errors[error.reason] };
  if (error._tag === "InvalidMatterUrgencyError")
    return { severity: "warning", ...messages.errors.invalidUrgency[error.reason] };
  if (error._tag === "InvalidPortalReviewError")
    return { severity: "warning", ...messages.errors.invalidPortalReview[error.reason] };
  if (error._tag === "InvalidOfferError")
    return { severity: "warning", ...messages.offers.errors[error.reason] };
  return { severity: "warning", ...messages.errors[matterErrorDetails[error._tag]] };
};
