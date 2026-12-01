import { Clock, Effect, Equal, Result } from "effect";
import { NoteStore, VaultFiles, sha256, type Frontmatter, type FrontmatterPatch } from "../notes";
import { InvalidRetentionDecisionError } from "./errors";
import {
  appendRetentionDecision,
  checkRetentionDecision,
  RETENTION_HISTORY,
  withOriginalRetentionPermit,
  type RemovalReference,
  type RetentionDecision,
} from "./private-content-decision";
import {
  currentClaimFields,
  originalClaims,
  type OriginalEdit,
} from "./private-original-references";
import {
  classificationOriginals,
  currentClassificationSource,
} from "./source-classification-proof";
import type { Source } from "./sources";

const retentionError = (reason: InvalidRetentionDecisionError["reason"]) =>
  new InvalidRetentionDecisionError({ reason });

const stale = () => Effect.fail(retentionError("stale"));

type OriginalRemovalPreview = {
  readonly path: string;
  readonly references: readonly RemovalReference[];
  readonly blocked: boolean;
  readonly proof: {
    readonly source: Source;
    readonly communityId: string;
    readonly digest: string;
    readonly edits: readonly OriginalEdit[];
    readonly sourceFields: Frontmatter;
  };
};

const sourceWithOriginal = (source: Source, path: string) =>
  Effect.gen(function* () {
    if (/\.md$/i.test(path) || path.trim() === "") return yield* stale();
    const live = yield* currentClassificationSource(source).pipe(
      Effect.catchTag("InvalidSourceClassificationError", stale),
    );
    if (live.path !== source.path) return yield* stale();
    const originals = yield* classificationOriginals(live);
    if (!originals.some((original) => original.resolved && original.path === path))
      return yield* stale();
    return live;
  });

const currentDigest = (path: string) =>
  VaultFiles.use((files) =>
    Effect.flatMap(files.read(path), (bytes) => (bytes === undefined ? stale() : sha256(bytes))),
  );

export const previewOriginalRemoval = (source: Source, path: string) =>
  Effect.gen(function* () {
    const live = yield* sourceWithOriginal(source, path);
    const communityId = live.values.community_id;
    if (communityId === undefined) return yield* stale();
    const digest = yield* currentDigest(path);
    const claims = yield* originalClaims({ path, communityId, digest }, live.path);
    const references = [
      ...new Map(claims.map(({ reference }) => [JSON.stringify(reference), reference])).values(),
    ];
    return {
      path,
      references,
      blocked: references.some(({ kind }) => kind === "unsupported"),
      proof: {
        source,
        communityId,
        digest,
        edits: claims.flatMap(({ edit }) => (edit === undefined ? [] : [edit])),
        sourceFields: currentClaimFields(live.frontmatter),
      },
    } satisfies OriginalRemovalPreview;
  });

const samePreview = (current: OriginalRemovalPreview, shown: OriginalRemovalPreview): boolean =>
  current.proof.digest === shown.proof.digest &&
  Equal.equals(current.proof.sourceFields, shown.proof.sourceFields) &&
  Equal.equals(current.proof.edits, shown.proof.edits) &&
  Equal.equals(current.references, shown.references);

const retentionSet = (frontmatter: Frontmatter, input: RetentionDecision, at: string) =>
  Result.map(appendRetentionDecision(frontmatter, { kind: "original" }, input, at), (history) => ({
    [RETENTION_HISTORY]: history,
  }));

type Change = { readonly path: string; readonly before: Frontmatter; readonly set: Frontmatter };

const prepareChange = (edit: OriginalEdit, input: RetentionDecision, at: string) =>
  Result.map(
    edit.source ? retentionSet(edit.before, input, at) : Result.succeed({}),
    (audit): Change => ({
      path: edit.path,
      before: edit.before,
      set: { ...edit.set, ...audit },
    }),
  );

const applyPatch = (path: string, expected: Frontmatter, patch: FrontmatterPatch) =>
  NoteStore.use((store) =>
    store.update(path, (current) =>
      Equal.equals(currentClaimFields(current), expected)
        ? Result.succeed(patch)
        : Result.fail(retentionError("stale")),
    ),
  );

const restore = ({ path, before, set }: Change) => {
  const keys = Object.keys(set);
  return applyPatch(
    path,
    { ...before, ...set },
    {
      set: Object.fromEntries(
        keys.filter((key) => before[key] !== undefined).map((key) => [key, before[key]]),
      ),
      remove: keys.filter((key) => before[key] === undefined),
    },
  );
};

const applyRemoval = (preview: OriginalRemovalPreview, changes: readonly Change[]) =>
  Effect.gen(function* () {
    const files = yield* VaultFiles;
    const completed: Change[] = [];
    const {
      path,
      proof: { communityId, digest, source },
    } = preview;
    let trashMayHaveMovedFile = false;
    return yield* Effect.gen(function* () {
      for (const change of changes) {
        yield* applyPatch(change.path, change.before, { set: change.set });
        completed.push(change);
      }
      const remaining = yield* originalClaims({ path, communityId, digest }, source.path);
      if (remaining.length > 0) return yield* stale();
      trashMayHaveMovedFile = true;
      const moved = yield* files.trashOriginal(path, digest).pipe(
        Effect.tapError((error) =>
          Effect.sync(() => {
            if (error._tag === "VaultReadError") trashMayHaveMovedFile = false;
          }),
        ),
      );
      if (!moved) {
        trashMayHaveMovedFile = false;
        return yield* stale();
      }
    }).pipe(
      Effect.catchCause((failure) =>
        Effect.gen(function* () {
          // A deleted or renamed path alone cannot prove that this command moved it.
          if (trashMayHaveMovedFile && !(yield* files.exists(path)))
            return yield* Effect.fail(retentionError("recovery"));
          const restored = yield* Effect.forEach(completed.toReversed(), (change) =>
            Effect.result(restore(change)),
          );
          if (restored.some(Result.isFailure))
            return yield* Effect.fail(retentionError("recovery"));
          return yield* Effect.failCause(failure);
        }),
      ),
    );
  });

const retainOriginal = (preview: OriginalRemovalPreview, input: RetentionDecision, at: string) =>
  Effect.gen(function* () {
    const { source, sourceFields } = preview.proof;
    const set = yield* Effect.fromResult(retentionSet(sourceFields, input, at));
    yield* applyPatch(source.path, sourceFields, { set });
  });

export const decideOriginalRemoval = (shown: OriginalRemovalPreview, input: RetentionDecision) =>
  withOriginalRetentionPermit(
    Effect.gen(function* () {
      yield* checkRetentionDecision(input);
      const current = yield* previewOriginalRemoval(shown.proof.source, shown.path);
      if (!samePreview(current, shown)) return yield* stale();
      const at = new Date(yield* Clock.currentTimeMillis).toISOString();
      if (input.decision === "retain") return yield* retainOriginal(current, input, at);
      if (current.blocked) return yield* Effect.fail(retentionError("blocked"));
      if (
        !current.proof.edits.some((edit) => edit.source && edit.path === current.proof.source.path)
      )
        return yield* stale();
      const changes = yield* Effect.forEach(current.proof.edits, (edit) =>
        Effect.fromResult(prepareChange(edit, input, at)),
      );
      return yield* Effect.uninterruptible(applyRemoval(current, changes));
    }),
  );
