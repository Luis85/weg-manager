// The public face of the communities module's application layer (ADR 0006): other layers and the
// composition files import only this.
export { InvalidCommunityError, SetupReviewChangedError } from "./errors";
export type { CommunitiesCatalog } from "./i18n/catalog";
export { communitiesDe } from "./i18n/de";
export { describeCommunityIssue } from "./i18n/describe";
export { communitiesEn } from "./i18n/en";
export { shownName, toCommunityList, type Community, type CommunityNoteIssue } from "./list";
export { communitiesModule } from "./module";
export { COMMUNITIES_SECTION, COMMUNITY_SETTINGS, SETUP } from "./routes";
export {
  CommunitySelectionService,
  communitySelection,
  communitySelectionChanges,
  communitySelectionLayer,
  selectCommunity,
  type CommunitySelection,
} from "./selection";
export {
  communityList,
  communityListChanges,
  createCommunity,
  deleteCommunity,
  updateCommunity,
} from "./use-cases";
export { describeCommunitiesError } from "./user-messages";
export { confirmSetup } from "./setup";
export { proposeSetupCommunity, reviewSetup } from "./setup-review";
export {
  clearSetupDraft,
  rememberSetupDraft,
  setupCreated,
  setupCreatedChanges,
  setupDraft,
  setupDraftChanges,
  type SetupDraft,
  type SetupReview,
  type SetupRow,
} from "./setup-state";
