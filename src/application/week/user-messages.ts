import type { RecordIssue } from "../../domain/notes";
import type { DecisionCardIssue } from "../../domain/week";
import { describeRecordIssue, type NotesCatalog, type RecordTexts } from "../notes";
import type { UserMessage } from "../shell";
import type { WeekError } from "./errors";
import type { WeekCatalog } from "./i18n/catalog";

/** The text of a week error. */
export const describeWeekError = (error: WeekError, messages: WeekCatalog): UserMessage => {
  switch (error._tag) {
    case "InvalidDecisionFollowUpError":
      return { severity: "warning", ...messages.errors.followUp[error.reason] };
    case "DecisionCardChangedError":
      return { severity: "warning", ...messages.errors.decisionChanged };
    case "WeekChangedError":
      return { severity: "warning", ...messages.errors.changed };
    case "InvalidDecisionCardError":
      return { severity: "warning", ...messages.errors.decisionInvalid };
    case "DecisionCardAssociationError":
      return { severity: "warning", ...messages.errors.decisionAssociation };
    case "DecisionCardDuplicateError":
      return { severity: "warning", ...messages.errors.decisionDuplicate };
    case "DecisionCardUnavailableError":
      return { severity: "warning", ...messages.errors.decisionUnavailable };
    case "InvalidHandoverError":
      return { severity: "warning", ...messages.handover.errors[error.reason] };
  }
};

export const describeDecisionCardIssue = (
  issue: RecordIssue | DecisionCardIssue,
  texts: RecordTexts<DecisionCardIssue>,
  notes: NotesCatalog,
) => describeRecordIssue(issue, notes, texts);
