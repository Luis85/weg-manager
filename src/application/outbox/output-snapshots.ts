import { Clock, Context, Effect, Equal, Layer, Result } from "effect";
import { outputType } from "../../domain/outbox";
import { withOriginalRetentionPermit } from "../matters";
import { NoteStore, readCurrentNote, type Note } from "../notes";
import { Clipboard } from "../shell";
import {
  assertCurrentOutput,
  assertOutputId,
  invalidOutput,
  type OutputPreview,
} from "./output-preview";
import { appendOutboxSnapshot } from "./snapshot-write";

class OutputWrites extends Context.Service<OutputWrites, Map<string, Note>>()(
  "weg-manager/application/OutputWrites",
) {}

export const outputWritesLayer = Layer.sync(OutputWrites, () => new Map());

const optional = (entries: readonly string[]) => (entries.length === 0 ? undefined : entries);

const snapshotValues = (preview: OutputPreview, reviewedAt: string) =>
  outputType.parse({
    title: preview.title,
    community_id: preview.communityId,
    audience: preview.request.audience.kind,
    recipient_id:
      preview.request.audience.kind === "owners" ? undefined : preview.request.audience.contactId,
    recipient_label: preview.recipientLabel,
    as_of: preview.asOf,
    anchor_matter_id: preview.request.anchorId,
    matter_ids: preview.request.matterIds,
    section_ids: optional(preview.request.sectionIds),
    attachment_paths: optional(preview.request.attachmentPaths),
    basis_hash: preview.basisHash,
    reviewed_at: reviewedAt,
  });

const storedPath = (id: string, pending: Map<string, Note>) =>
  Effect.gen(function* () {
    const store = yield* NoteStore;
    const matches = (yield* store.list).filter(({ frontmatter }) => frontmatter["id"] === id);
    if (matches.length > 1) return yield* Effect.fail(invalidOutput("stale"));
    const found = matches[0];
    if (found !== undefined) pending.delete(id);
    return found?.path ?? pending.get(id)?.path;
  });

const readStoredOutput = (preview: OutputPreview, path: string) =>
  Effect.gen(function* () {
    const { body, ...actual } = yield* readCurrentNote(path).pipe(
      Effect.catchTag("NoteNotFoundError", () => Effect.fail(invalidOutput("stale"))),
    );
    const stamp = actual.frontmatter["reviewed_at"];
    if (typeof stamp !== "string") return yield* Effect.fail(invalidOutput("stale"));
    const expected = snapshotValues(preview, stamp);
    if (Result.isFailure(expected) || body !== preview.text)
      return yield* Effect.fail(invalidOutput("stale"));
    if (!Equal.equals(actual.frontmatter, outputType.newFrontmatter(preview.id, expected.success)))
      return yield* Effect.fail(invalidOutput("stale"));
    return actual;
  });

/** A confirmed preview has one stable note ID, including during delayed indexing. */
export const saveReviewedOutput = (preview: OutputPreview, confirmed: boolean) =>
  OutputWrites.use((pending) =>
    Effect.gen(function* () {
      if (confirmed !== true) return yield* Effect.fail(invalidOutput("unreviewed"));
      yield* assertOutputId(preview.id);
      const path = yield* storedPath(preview.id, pending);
      const current = yield* assertCurrentOutput(preview);
      if (path !== undefined) return yield* readStoredOutput(current, path);
      const reviewedAt = new Date(yield* Clock.currentTimeMillis).toISOString();
      const values = snapshotValues(current, reviewedAt);
      if (Result.isFailure(values)) return yield* Effect.fail(invalidOutput("scope"));
      return yield* appendOutboxSnapshot({
        type: outputType,
        id: current.id,
        title: current.title,
        values: values.success,
        pending,
        body: current.text,
      });
    }),
  ).pipe(withOriginalRetentionPermit);

/** Only the reviewed, saved body leaves the plugin after another live scope check. */
export const copyReviewedOutput = (preview: OutputPreview, saved: Note) =>
  OutputWrites.use((pending) =>
    Effect.gen(function* () {
      yield* assertOutputId(preview.id);
      if (saved.frontmatter["id"] !== preview.id)
        return yield* Effect.fail(invalidOutput("unreviewed"));
      const path = yield* storedPath(preview.id, pending);
      if (path === undefined) return yield* Effect.fail(invalidOutput("unreviewed"));
      const current = yield* assertCurrentOutput(preview);
      yield* readStoredOutput(current, path);
      const { text } = current;
      return yield* Clipboard.use((clipboard) => Effect.as(clipboard.write(text), text));
    }),
  ).pipe(withOriginalRetentionPermit);
