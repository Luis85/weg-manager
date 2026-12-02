import { Clock, Context, Effect, Equal, Layer, Result } from "effect";
import type { RecordValues } from "../../domain/notes";
import { outputType, type OutputAudience, type OutputRequest } from "../../domain/outbox";
import { withOriginalRetentionPermit } from "../matters";
import { noteSnapshot, NoteStore, readCurrentNote, type Note } from "../notes";
import { Clipboard } from "../shell";
import {
  assertCurrentOutput,
  assertOutputId,
  invalidOutput,
  outputContent,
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

const pendingPath = (id: string, path: string, pending: Map<string, Note>) =>
  readCurrentNote(path).pipe(
    Effect.map((note) => {
      const current = outputType.decode(note);
      return current.kind === "editable" && current.id === id ? [current] : [];
    }),
    Effect.catchTags({
      NoteNotFoundError: () =>
        Effect.sync(() => {
          pending.delete(id);
          return [];
        }),
      NoteUnreadableError: () => Effect.succeed([]),
    }),
  );

/** Choices include completed writes while Obsidian's index is catching up. */
export const readOutputRows = OutputWrites.use((pending) =>
  Effect.gen(function* () {
    const snapshot = yield* noteSnapshot(outputType);
    if (snapshot.failure !== undefined) return yield* Effect.fail(snapshot.failure);
    for (const id of snapshot.byId.keys()) pending.delete(id);
    const recent = yield* Effect.forEach([...pending], ([id, note]) =>
      pendingPath(id, note.path, pending),
    );
    return [...snapshot.byId.values(), ...recent.flat()];
  }),
);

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

type SavedOutputValues = RecordValues<typeof outputType.fields>;

const audienceOf = ({ audience, recipient_id }: SavedOutputValues): OutputAudience | undefined => {
  if (audience === "owners") return { kind: "owners" };
  return recipient_id === undefined ? undefined : { kind: audience, contactId: recipient_id };
};

const requestOf = (values: SavedOutputValues): OutputRequest | undefined => {
  const audience = audienceOf(values);
  if (audience === undefined) return undefined;
  return {
    anchorId: values.anchor_matter_id,
    audience,
    matterIds: values.matter_ids,
    sectionIds: values.section_ids ?? [],
    attachmentPaths: values.attachment_paths ?? [],
  };
};

/** Load the reviewed basis from a stored record, retaining the day printed in that review. */
export const readOutputForHandoff = (id: string) =>
  OutputWrites.use((pending) =>
    Effect.gen(function* () {
      yield* assertOutputId(id);
      const path = yield* storedPath(id, pending);
      if (path === undefined) return yield* Effect.fail(invalidOutput("unreviewed"));
      const actual = yield* readCurrentNote(path).pipe(
        Effect.catchTag("NoteNotFoundError", () => Effect.fail(invalidOutput("stale"))),
      );
      const output = outputType.decode(actual);
      if (output.kind !== "editable" || output.id !== id)
        return yield* Effect.fail(invalidOutput("stale"));
      if (actual.frontmatter["removed_attachment_count"] !== undefined)
        return yield* Effect.fail(invalidOutput("attachment"));
      const parsed = outputType.parse(output.values);
      if (Result.isFailure(parsed)) return yield* Effect.fail(invalidOutput("stale"));
      const request = requestOf(parsed.success);
      if (request === undefined) return yield* Effect.fail(invalidOutput("stale"));
      const current = yield* outputContent(request, parsed.success.as_of).pipe(
        Effect.catchTag("InvalidOutputError", (error) =>
          Effect.fail(error.reason === "attachment" ? error : invalidOutput("stale")),
        ),
      );
      const preview = { ...current, id } satisfies OutputPreview;
      yield* readStoredOutput(preview, path);
      return preview;
    }),
  );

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
