import { Clock, Effect, Equal, Result } from "effect";
import {
  manualHistoryText,
  matterType,
  removeManualHistoryText,
  removeTextSelection,
  selectionText,
  sourceType,
  type TextSelection,
} from "../../domain/matters";
import type { NoteFields, NoteType } from "../../domain/notes";
import { NoteStore, noteSnapshot, readCurrentNote, type FrontmatterPatch } from "../notes";
import { InvalidRetentionDecisionError } from "./errors";
import type { Matter } from "./list";
import {
  appendRetentionDecision,
  checkRetentionDecision,
  withOriginalRetentionPermit,
  RETENTION_HISTORY,
  type RemovalReference,
  type RetentionDecision,
} from "./private-content-decision";
import { textRemovalReferences, type TextReferenceScope } from "./private-text-references";
import type { Source } from "./sources";

export type TextRemovalTarget =
  | { readonly kind: "source-text"; readonly source: Source }
  | { readonly kind: "history-text"; readonly matter: Matter; readonly entryId: string };

type LiveNote = Effect.Success<ReturnType<typeof readCurrentNote>>;

type TextRemovalPreview = {
  readonly text: string;
  readonly references: readonly RemovalReference[];
  readonly scope: TextReferenceScope;
  readonly snapshot: LiveNote;
  readonly target: TextRemovalTarget;
};

type TextRemovalInput = RetentionDecision & { readonly selection?: TextSelection };

const stale = () => new InvalidRetentionDecisionError({ reason: "stale" });
const invalid = () => new InvalidRetentionDecisionError({ reason: "invalid" });

const indexedPath = <F extends NoteFields>(type: NoteType<F>, shown: Source | Matter) =>
  Effect.gen(function* () {
    if (!shown.editable || shown.id === undefined) return yield* Effect.fail(stale());
    const snapshot = yield* noteSnapshot(type);
    if (snapshot.failure !== undefined) return yield* Effect.fail(snapshot.failure);
    const row = snapshot.byId.get(shown.id);
    if (row?.kind !== "editable") return yield* Effect.fail(stale());
    return { id: shown.id, path: row.path };
  });

const targetPath = (target: TextRemovalTarget) =>
  target.kind === "source-text"
    ? indexedPath(sourceType, target.source)
    : indexedPath(matterType, target.matter);

const sourceScope = (
  source: Source,
  id: string,
  note: LiveNote,
): TextReferenceScope | undefined => {
  const decoded = sourceType.decode(note);
  if (decoded.kind !== "editable" || decoded.id !== id) return undefined;
  const { community_id, matter_ids } = decoded.values;
  if (
    community_id !== source.values.community_id ||
    !Equal.equals(matter_ids, source.values.matter_ids)
  )
    return undefined;
  return {
    kind: "source-text",
    sourceId: id,
    communityId: community_id,
    matterIds: new Set(matter_ids),
  };
};

const matterScope = (
  target: Extract<TextRemovalTarget, { kind: "history-text" }>,
  id: string,
  note: LiveNote,
): TextReferenceScope | undefined => {
  const decoded = matterType.decode(note);
  if (decoded.kind !== "editable" || decoded.id !== id) return undefined;
  const communityId = decoded.values.community_id;
  if (communityId !== target.matter.values.community_id) return undefined;
  return { kind: "history-text", entryId: target.entryId, communityId, matterIds: new Set([id]) };
};

export const readTextRemoval = (target: TextRemovalTarget) =>
  Effect.gen(function* () {
    const { id, path } = yield* targetPath(target);
    const snapshot = yield* readCurrentNote(path);
    const scope =
      target.kind === "source-text"
        ? sourceScope(target.source, id, snapshot)
        : matterScope(target, id, snapshot);
    if (scope === undefined) return yield* Effect.fail(stale());
    const raw =
      target.kind === "source-text"
        ? snapshot.body
        : manualHistoryText(snapshot.body, target.entryId);
    if (raw === undefined) return yield* Effect.fail(invalid());
    const references = yield* textRemovalReferences(scope, path, snapshot.body);
    return {
      text: selectionText(raw),
      references,
      scope,
      snapshot,
      target,
    } satisfies TextRemovalPreview;
  });

const removalBody = ({ snapshot, target }: TextRemovalPreview, input: TextRemovalInput) => {
  if (input.decision === "retain") return snapshot.body;
  const selection = input.selection;
  if (selection === undefined) return undefined;
  return target.kind === "source-text"
    ? removeTextSelection(snapshot.body, selection)
    : removeManualHistoryText(snapshot.body, target.entryId, selection);
};

const decisionPatch = (
  preview: TextRemovalPreview,
  input: TextRemovalInput,
  at: string,
): Result.Result<FrontmatterPatch, InvalidRetentionDecisionError> =>
  Result.map(
    appendRetentionDecision(preview.snapshot.frontmatter, preview.target, input, at),
    (history) => ({
      set: { [RETENTION_HISTORY]: history },
      ...(input.decision === "remove" && preview.target.kind === "source-text"
        ? { remove: ["portal_reviewed_on"] }
        : {}),
    }),
  );

/** The current note must still match exactly what the board reviewed, inside the write itself. */
export const applyTextRemoval = (preview: TextRemovalPreview, input: TextRemovalInput) =>
  Effect.gen(function* () {
    yield* checkRetentionDecision(input);
    const edit = removalBody(preview, input);
    if (edit === undefined) return yield* Effect.fail(invalid());
    const { path } = yield* targetPath(preview.target);
    if (path !== preview.snapshot.path) return yield* Effect.fail(stale());
    const references = yield* textRemovalReferences(preview.scope, path, preview.snapshot.body);
    if (!Equal.equals(references, preview.references)) return yield* Effect.fail(stale());
    const at = new Date(yield* Clock.currentTimeMillis).toISOString();
    const patch = decisionPatch(preview, input, at);
    const store = yield* NoteStore;
    return yield* store.update(
      path,
      (current, body) =>
        body === preview.snapshot.body && Equal.equals(current, preview.snapshot.frontmatter)
          ? patch
          : Result.fail(stale()),
      input.decision === "remove" ? () => edit : undefined,
    );
  }).pipe(withOriginalRetentionPermit);
