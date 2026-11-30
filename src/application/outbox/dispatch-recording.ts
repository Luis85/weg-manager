import { Context, Effect, Equal, Layer, Result, Semaphore, Struct } from "effect";
import { parseRecordId, parseSchemaMarker, type RecordValues } from "../../domain/notes";
import {
  dispatchOriginOf,
  dispatchType,
  validateDispatchInput,
  type DispatchFields,
  type DispatchInput,
  type DispatchOrigin,
} from "../../domain/outbox";
import { withOriginalRetentionPermit } from "../matters";
import { NoteStore, type Note } from "../notes";
import { today } from "../shell";
import { withDispatchSource, type DispatchPreview } from "./dispatch-preview";
import { invalidDispatch, matchingResend, requireDispatch } from "./dispatch-records";
import { readLiveRecord } from "./live-records";
import { appendOutboxSnapshot } from "./snapshot-write";

type DispatchValues = RecordValues<DispatchFields>;

class DispatchWrites extends Context.Service<
  DispatchWrites,
  { readonly lock: Semaphore.Semaphore; readonly pending: Map<string, Note> }
>()("weg-manager/application/DispatchWrites") {}

export const dispatchWritesLayer = Layer.effect(
  DispatchWrites,
  Effect.map(Semaphore.make(1), (lock) => ({ lock, pending: new Map() })),
);

const optional = (value: string): string | undefined => value.trim() || undefined;

const actualVersions = (preview: DispatchPreview, input: DispatchInput) =>
  Object.fromEntries(
    preview.texts
      .filter(({ language }) => input.languages.includes(language))
      .map(({ language, text }) => ["text_" + language, text]),
  );

const sourceFields = (preview: DispatchPreview, input: DispatchInput) =>
  preview.recipient.kind === "contact"
    ? {
        message_bundle_id: preview.origin.id,
        recipient_id: preview.recipient.id,
        recipient_label: preview.recipient.label,
        text: preview.text,
      }
    : {
        owner_information_id: preview.origin.id,
        recipient_label: input.recipientLabel.trim(),
        ...actualVersions(preview, input),
      };

const optionalPaths = (paths: readonly string[]): readonly string[] | undefined =>
  paths.length > 0 ? paths : undefined;

const dispatchValues = (preview: DispatchPreview, input: DispatchInput, day: string) =>
  Effect.gen(function* () {
    const issues = validateDispatchInput(input, day, preview);
    if (issues.length > 0) return yield* Effect.fail(invalidDispatch("field", issues));

    const fields = dispatchType.parse({
      title: preview.title,
      community_id: preview.communityId,
      matter_ids: preview.matterIds.length > 0 ? preview.matterIds : undefined,
      message_bundle_id: preview.origin.kind === "message-bundle" ? preview.origin.id : undefined,
      owner_information_id:
        preview.origin.kind === "owner-information" ? preview.origin.id : undefined,
      resend_of_id: preview.resendOfId,
      sent_on: input.sentOn,
      channel: input.channel,
      ...sourceFields(preview, input),
      attachment_paths: optionalPaths(preview.attachmentPaths),
      message_ref: optional(input.messageRef),
      note: optional(input.note),
    });
    if (Result.isFailure(fields) || dispatchOriginOf(fields.success) === undefined) {
      return yield* Effect.fail(invalidDispatch("scope"));
    }
    return fields.success;
  });

const isDispatchNote = (note: Note): boolean => {
  const schema = parseSchemaMarker(note.frontmatter["schema"]);
  return schema.kind === "record" && schema.type === dispatchType.type;
};

type PendingNote =
  { readonly state: "indexed" } | { readonly state: "live" | "unresolved"; readonly note: Note };

const pendingNote = (
  store: NoteStore["Service"],
  id: string,
  remembered: Note,
  listed: readonly Note[],
) =>
  Effect.gen(function* () {
    if (listed.some((note) => note.frontmatter["id"] === id && note.path === remembered.path)) {
      return { state: "indexed" } satisfies PendingNote;
    }
    const actual = yield* store
      .update(remembered.path, () => Result.succeed({}))
      .pipe(Effect.catchTag("NoteNotFoundError", () => Effect.succeed(undefined)));
    if (actual !== undefined && actual.frontmatter["id"] === id && isDispatchNote(actual)) {
      return { state: "live", note: actual } satisfies PendingNote;
    }
    // The old path is gone or now names another record. Indexing may catch up with a rename.
    if (listed.some((note) => note.frontmatter["id"] === id))
      return { state: "indexed" } satisfies PendingNote;
    return { state: "unresolved", note: remembered } satisfies PendingNote;
  });

const knownRecords = (pending: Map<string, Note>) =>
  Effect.gen(function* () {
    const store = yield* NoteStore;
    const live = (yield* store.list).filter(isDispatchNote);
    const unresolved: Note[] = [];
    for (const [id, note] of pending) {
      const seen = yield* pendingNote(store, id, note, live);
      if (seen.state === "indexed") pending.delete(id);
      else if (seen.state === "live") live.push(seen.note);
      else unresolved.push(seen.note);
    }
    return { live, unresolved };
  });

type KnownRecords = Effect.Success<ReturnType<typeof knownRecords>>;

const replay = (known: KnownRecords, id: string, expected: DispatchValues) =>
  Effect.gen(function* () {
    if (known.unresolved.some((note) => note.frontmatter["id"] === id)) {
      return yield* Effect.fail(invalidDispatch("stale"));
    }
    const matches = known.live.filter((note) => note.frontmatter["id"] === id);
    if (matches.length > 1) return yield* Effect.fail(invalidDispatch("stale"));
    const location = matches[0];
    if (location === undefined) return undefined;
    const note = yield* readLiveRecord(dispatchType, { id, path: location.path }).pipe(
      Effect.catchTag("InvalidMessageBundleError", () => Effect.fail(invalidDispatch("stale"))),
    );
    const recorded = Object.fromEntries(
      Object.entries(expected).filter(([, value]) => value !== undefined),
    );
    if (note.issues.length > 0 || !Equal.equals(note.values, recorded)) {
      return yield* Effect.fail(invalidDispatch("stale"));
    }
    return { path: note.path, frontmatter: note.frontmatter };
  });

const recordsOrigin = (note: Note, origin: DispatchOrigin): boolean => {
  const field = origin.kind === "message-bundle" ? "message_bundle_id" : "owner_information_id";
  return note.frontmatter[field] === origin.id;
};

const verifyIntent = (known: KnownRecords, preview: DispatchPreview) =>
  Effect.gen(function* () {
    if (preview.resendOfId === undefined) {
      if (known.unresolved.some((note) => recordsOrigin(note, preview.origin))) {
        return yield* Effect.fail(invalidDispatch("stale"));
      }
      if (known.live.some((note) => recordsOrigin(note, preview.origin))) {
        return yield* Effect.fail(invalidDispatch("duplicate"));
      }
      return;
    }
    const prior = yield* requireDispatch(preview.resendOfId);
    if (
      !matchingResend(prior, preview.origin, preview.communityId) ||
      prior.note.id === preview.id
    ) {
      return yield* Effect.fail(invalidDispatch("scope"));
    }
  });

const snapshotOf = (preview: DispatchPreview) =>
  Struct.omit(preview, ["id", "source", "defaultDate", "resendOfId"]);

/** Appends the explicitly confirmed actual dispatch. Replaying that confirmation is idempotent. */
export const recordDispatch = (preview: DispatchPreview, input: DispatchInput) =>
  DispatchWrites.use(({ lock, pending }) =>
    lock.withPermit(
      Effect.gen(function* () {
        if (parseRecordId(preview.id)?.type !== dispatchType.type) {
          return yield* Effect.fail(invalidDispatch("scope"));
        }
        const values = yield* dispatchValues(preview, input, yield* today);
        const known = yield* knownRecords(pending);
        const existing = yield* replay(known, preview.id, values);
        if (existing !== undefined) return existing;

        yield* verifyIntent(known, preview);
        return yield* withDispatchSource(preview.source, (live) =>
          Effect.gen(function* () {
            if (!Equal.equals(live, snapshotOf(preview))) {
              return yield* Effect.fail(invalidDispatch("stale"));
            }
            return yield* appendOutboxSnapshot({
              type: dispatchType,
              id: preview.id,
              title: values.title,
              values,
              pending,
            });
          }),
        );
      }),
    ),
  ).pipe(withOriginalRetentionPermit);
