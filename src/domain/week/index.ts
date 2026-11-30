// The public face of the week domain (ADR 0006): other modules and layers import only this.
export {
  BRIEFING_MAX_SENTENCES,
  addDays,
  weekBriefing,
  weekStartOf,
  type Briefing,
  type BriefingInput,
  type Coverage,
  type DeadlineState,
  type Sentence,
  type SentenceCode,
} from "./briefing";
export { weekType, type WeekFields } from "./week-type";
export {
  HANDOVER_FOCUS_LIMIT,
  HandoverIssue,
  confirmedHandover,
  flattenHandoverFocuses,
  handoverDay,
  handoverType,
  validateHandover,
  type HandoverFields,
  type HandoverFocus,
  type HandoverInput,
} from "./handover";
export {
  decisionSelection,
  type Candidate,
  type Selection,
  type SelectionInput,
  type SelectionReason,
} from "./selection";

export {
  DECISION_OPTION_SLOTS,
  DecisionCardIssue,
  canChooseDecision,
  decisionCardType,
  decisionCardValues,
  decisionOptionFields,
  validateDecisionCard,
  validateDecisionChoice,
  validateReviewOn,
  type DecisionCardFields,
  type DecisionCardInput,
} from "./decision-card";
export {
  canReceiveDecisionDraft,
  followUpState,
  messageDraftType,
  validateFollowUpMessage,
} from "./follow-up";
