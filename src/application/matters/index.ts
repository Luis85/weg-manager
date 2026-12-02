// The public face of the matters module's application layer (ADR 0006): other layers and the
// composition files import only this.
export {
  InvalidDueChangeError,
  InvalidHistoryEntryError,
  InvalidMatterError,
  InvalidMergeError,
  InvalidSplitError,
  InvalidSourceError,
  InvalidStatusChangeError,
  InvalidTodoError,
} from "./errors";
export { addHistoryEntry, changeDue, changeStatus, matterHistory } from "./history";
export { describeMatterIssue, describeSourceIssue, describeTodoIssue } from "./i18n/describe";
export { mergeMatters, splitMatter } from "./lineage";
export {
  createOffer,
  offerComparisonChanges,
  offerComparisonRevision,
  preferOffer,
  readOfferComparison,
  type OfferComparison,
  type OfferComparisonRow,
} from "./offers";
export { readReactionSourceProof, recordReaction, type ReactionSourceProof } from "./reactions";
export { readPortalReview, reviewPortalSource, setMatterUrgency } from "./overview-actions";
export {
  RETENTION_HISTORY,
  withOriginalRetentionPermit,
  type RemovalReference,
  type RetentionDecision,
} from "./private-content-decision";
export { decideOriginalRemoval, previewOriginalRemoval } from "./private-original-removal";
export {
  endSourceCapture,
  resumeSourceCapture,
  sourceCapture,
  sourceCaptureChanges,
  startSourceCapture,
  type SourceCaptureProgress,
} from "./source-capture";
export { applyTextRemoval, readTextRemoval, type TextRemovalTarget } from "./private-text-removal";
export {
  classifySourceContent,
  confirmSourceClassification,
  openClassifiedOriginal,
  readSourceClassification,
  type ClassifiedSourceItem,
} from "./source-classification";
export {
  originalClaimUnchanged,
  originalDisclosure,
  originalDisclosureProof,
  reviewedSourceText,
} from "./source-classification-proof";
export { shownName, type Matter } from "./list";
export { mattersModule } from "./module";
export { MATTERS } from "./routes";
export { createMatter, matterList, matterListChanges, updateMatter } from "./use-cases";
export {
  completeTodo,
  createFollowUpTodo,
  createTodo,
  todoList,
  todoListChanges,
  updateTodo,
  type Todo,
} from "./todos";
export {
  canMove,
  captureSource,
  openSourceFile,
  plannedPaths,
  sourceFiles,
  sourceList,
  sourceListChanges,
  sourceText,
  type Capture,
  type Source,
} from "./sources";
export { matterAnchoredRoute } from "./routes";
export { readMatterProvenance, relatedMatterProvenance } from "./matter-provenance";
