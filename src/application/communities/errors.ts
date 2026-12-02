import { Schema } from "effect";
import { CommunityFieldIssue } from "../../domain/communities";

/**
 * A community the user wants to save breaks a rule: a field rule of the note type, a short code
 * another community has, or a colour another community uses. Nothing was written. The form shows
 * each issue at its field. The issues hold codes and keys and, where the sentence needs them, the
 * taken short code with the other community's name or the unknown colour as written: note content
 * for the form, as in `NoteEditConflictError`. Its message is empty and nothing logs it.
 */
export class InvalidCommunityError extends Schema.TaggedError<InvalidCommunityError>()(
  "InvalidCommunityError",
  { issues: Schema.Array(CommunityFieldIssue) },
) {}

/** The prospective write must be reviewed again against the current vault. */
export class SetupReviewChangedError extends Schema.TaggedError<SetupReviewChangedError>()(
  "SetupReviewChangedError",
  {},
) {}

/** Every expected failure of the communities module. Each needs a text in its describer. */
export type CommunitiesError = InvalidCommunityError | SetupReviewChangedError;

/** One key per member of `CommunitiesError`; typecheck fails while one is missing or extra. */
export const COMMUNITIES_ERROR_TAG_KEYS = {
  InvalidCommunityError: true,
  SetupReviewChangedError: true,
} satisfies Record<CommunitiesError["_tag"], true>;
