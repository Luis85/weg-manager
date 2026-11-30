import { Effect, Result } from "effect";
import {
  canReviewOwnerInformation,
  ownerInformationContent,
  ownerInformationRevision,
  ownerInformationType,
  type BundleLanguage,
  type OwnerInformationInput,
} from "../../domain/outbox";
import { withOriginalRetentionPermit } from "../matters";
import { NoteStore, sha256, VaultFiles } from "../notes";
import { Clipboard } from "../shell";
import {
  authoredOwnerIssues,
  guardOwnerInformation,
  invalidOwnerInformation,
  readSavedOwnerInformation,
  withOwnerInformationWrite,
  type OwnerInformation,
  type SavedOwnerInformation,
} from "./owner-information-records";
import { checkOwnerInformationScope, ownerAttachmentDigests } from "./owner-information-scope";

export type OwnerInformationPreview = {
  readonly content: OwnerInformationInput;
  readonly approvals: { readonly de: boolean; readonly en: boolean };
  readonly fingerprint: string;
};

type Digests = Effect.Success<ReturnType<typeof ownerAttachmentDigests>>;

const validAuthoredFields = (note: SavedOwnerInformation): boolean =>
  authoredOwnerIssues(note.issues).length === 0;

const reviewKey = (language: BundleLanguage) => (language === "de" ? "review_de" : "review_en");
const textKey = (language: BundleLanguage) => (language === "de" ? "text_de" : "text_en");

const buildPreview = (
  note: SavedOwnerInformation,
  content: OwnerInformationInput,
  digests: Digests | undefined,
) =>
  Effect.gen(function* () {
    const revision = ownerInformationRevision(note.id, content);
    const bytes = new TextEncoder().encode(JSON.stringify([revision, digests ?? null]));
    const fingerprint = yield* sha256(bytes);
    const ready =
      digests !== undefined && validAuthoredFields(note) && canReviewOwnerInformation(content);
    return {
      content,
      approvals: {
        de: ready && note.values.review_de === fingerprint,
        en: ready && note.values.review_en === fingerprint,
      },
      fingerprint,
    } satisfies OwnerInformationPreview;
  });

export const readOwnerInformation = (owner: OwnerInformation) =>
  Effect.gen(function* () {
    const note = yield* readSavedOwnerInformation(owner);
    const content = ownerInformationContent(note.values);
    const digests = yield* ownerAttachmentDigests(content).pipe(
      Effect.catchTag("InvalidOwnerInformationError", () => Effect.succeed(undefined)),
    );
    return yield* buildPreview(note, content, digests);
  });

const exactRevision = (
  id: string,
  content: OwnerInformationInput,
  expected: OwnerInformationPreview,
) => {
  const revision = ownerInformationRevision(id, content);
  return revision === ownerInformationRevision(id, expected.content)
    ? Effect.succeed(revision)
    : Effect.fail(invalidOwnerInformation("stale"));
};

const reviewTarget = (owner: OwnerInformation, expected: OwnerInformationPreview) =>
  Effect.gen(function* () {
    const note = yield* readSavedOwnerInformation(owner);
    const content = ownerInformationContent(note.values);
    const revision = yield* exactRevision(note.id, content, expected);
    if (!validAuthoredFields(note)) return yield* Effect.fail(invalidOwnerInformation("field"));
    if (!canReviewOwnerInformation(content)) {
      return yield* Effect.fail(invalidOwnerInformation("incomplete"));
    }
    const digests = yield* ownerAttachmentDigests(content);
    const preview = yield* buildPreview(note, content, digests);
    if (preview.fingerprint !== expected.fingerprint) {
      return yield* Effect.fail(invalidOwnerInformation("stale"));
    }
    return { note, revision, preview };
  });

type ReviewTarget = Effect.Success<ReturnType<typeof reviewTarget>>;

const withReviewTarget = <A, E, R>(
  owner: OwnerInformation,
  expected: OwnerInformationPreview,
  use: (target: ReviewTarget, store: NoteStore["Service"]) => Effect.Effect<A, E, R>,
) =>
  withOwnerInformationWrite(
    Effect.gen(function* () {
      const target = yield* reviewTarget(owner, expected);
      const store = yield* NoteStore;
      return yield* use(target, store);
    }),
  );

export const reviewOwnerInformation = (
  owner: OwnerInformation,
  language: BundleLanguage,
  expected: OwnerInformationPreview,
) =>
  withReviewTarget(owner, expected, ({ note, revision, preview }, store) =>
    Effect.gen(function* () {
      const saved = yield* store.update(
        note.path,
        guardOwnerInformation(note, revision, (current) =>
          validAuthoredFields(current)
            ? Result.succeed({ set: { [reviewKey(language)]: preview.fingerprint } })
            : Result.fail(invalidOwnerInformation("field")),
        ),
      );
      const decoded = ownerInformationType.decode(saved);
      if (decoded.kind !== "editable") {
        return yield* Effect.fail(invalidOwnerInformation("stale"));
      }
      return {
        ...preview,
        approvals: {
          de: decoded.values.review_de === preview.fingerprint,
          en: decoded.values.review_en === preview.fingerprint,
        },
      };
    }),
  );

const confirmBoth = (actual: SavedOwnerInformation, fingerprint: string) => {
  if (!validAuthoredFields(actual)) return Result.fail(invalidOwnerInformation("field"));
  return actual.values.review_de === fingerprint && actual.values.review_en === fingerprint
    ? Result.succeed({})
    : Result.fail(invalidOwnerInformation("unreviewed"));
};

/** Uses the exact live owner review while other plugin actions cannot change it. */
export const withApprovedOwnerInformation = <A, E, R>(
  owner: OwnerInformation,
  expected: OwnerInformationPreview,
  use: (preview: OwnerInformationPreview) => Effect.Effect<A, E, R>,
) =>
  withReviewTarget(owner, expected, ({ note, revision, preview }, store) =>
    Effect.gen(function* () {
      yield* store.update(
        note.path,
        guardOwnerInformation(note, revision, (actual) => confirmBoth(actual, preview.fingerprint)),
      );
      return yield* use(preview);
    }),
  );

export const copyOwnerInformation = (
  owner: OwnerInformation,
  language: BundleLanguage,
  expected: OwnerInformationPreview,
) =>
  withApprovedOwnerInformation(owner, expected, (preview) => {
    const text = preview.content[textKey(language)];
    return Clipboard.use((clipboard) => Effect.as(clipboard.write(text), text));
  }).pipe(withOriginalRetentionPermit);

/** Opens the currently selected original from the reviewed scope for visual inspection. */
export const openOwnerInformationAttachment = (
  owner: OwnerInformation,
  path: string,
  expected: OwnerInformationPreview,
) =>
  withOwnerInformationWrite(
    Effect.gen(function* () {
      const note = yield* readSavedOwnerInformation(owner);
      const content = ownerInformationContent(note.values);
      yield* exactRevision(note.id, content, expected);
      if (!validAuthoredFields(note)) return yield* Effect.fail(invalidOwnerInformation("field"));
      if (!content.attachment_paths.includes(path)) {
        return yield* Effect.fail(invalidOwnerInformation("attachment"));
      }
      yield* checkOwnerInformationScope({ ...content, attachment_paths: [path] });
      yield* VaultFiles.use((files) => files.open(path));
    }),
  );
