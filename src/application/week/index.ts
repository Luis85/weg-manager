// The public face of the week module's application layer (ADR 0006): other layers and the
// composition files import only this.
export { weekModule } from "./module";
export { saveWeekText, weekList, weekListChanges, weekText, type WeekNote } from "./notes";
export { WEEK } from "./routes";
export {
  confirmHandover,
  handoverList,
  handoverListChanges,
  openHandoverMatter,
  readLatestHandover,
  type Handover,
  type ScopedHandover,
} from "./handover";
export {
  createDecisionCard,
  decisionCardInitial,
  decisionCardList,
  decisionCardListChanges,
  findDecisionCard,
  updateDecisionCard,
  withDecisionCardPermit,
  type DecisionCard,
} from "./decision-cards";
export { describeDecisionCardIssue } from "./user-messages";
export {
  confirmDecisions,
  deferDecision,
  reopenDecision,
  withdrawDecision,
} from "./decision-actions";
export {
  decisionFollowUpPreview,
  messageDraftList,
  messageDraftListChanges,
  prepareDecisionFollowUps,
} from "./decision-follow-up";
