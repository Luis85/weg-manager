import { Clock, Effect, Equal, Result, Schema } from "effect";
import {
  googleAttemptType,
  type GoogleAttemptStatus,
  type GoogleService,
} from "../../domain/google";
import { parseRecordId } from "../../domain/notes";
import { NoteStore, readCurrentNote, recordFolder, VaultFiles, type Note } from "../notes";
import { SettingsService } from "../shell";
import type { GoogleBasis } from "./basis";
import { googleError } from "./errors";
import type { DriveTransferResult, GoogleCredentials, GooglePreview, GoogleWrite } from "./ports";

const StepStatus = Schema.Literals(["confirmed", "failed", "unknown", "not-attempted"]);
const DriveFile = Schema.Struct({
  name: Schema.String,
  target: Schema.optionalKey(
    Schema.Struct({
      status: StepStatus,
      reference: Schema.optionalKey(Schema.String),
    }),
  ),
  upload: StepStatus,
  reference: Schema.optionalKey(Schema.String),
  permissions: Schema.Array(
    Schema.Struct({
      recipient: Schema.String,
      status: StepStatus,
      reference: Schema.optionalKey(Schema.String),
    }),
  ),
  link: Schema.optionalKey(
    Schema.String.check(
      Schema.isPattern(/^https:\/\/drive\.google\.com\/file\/d\/[A-Za-z0-9_-]+\/view$/),
    ),
  ),
});
const Content = Schema.Struct({
  text: Schema.String,
  cc: Schema.Array(Schema.String),
  bcc: Schema.Array(Schema.String),
  reviewedFiles: Schema.Array(Schema.Struct({ name: Schema.String, digest: Schema.String })),
  files: Schema.Array(DriveFile),
});
const decodeBody = Schema.decodeUnknownOption(Schema.fromJsonString(Content));

export type GoogleAttempt = {
  readonly id: string;
  readonly service: GoogleService;
  readonly account: string;
  readonly community: string;
  readonly title: string;
  readonly recipients: readonly string[];
  readonly stamp: string;
  readonly status: GoogleAttemptStatus;
  readonly messageId?: string;
  readonly reference?: string;
  readonly files: readonly (typeof DriveFile.Type)[];
};

const schemaName = "weg-manager.google-attempt/v1";
const isAttempt = ({ frontmatter }: Note) => frontmatter["schema"] === schemaName;
const attemptFolder = Effect.map(
  SettingsService.use((settings) => settings.current),
  ({ rootFolder }) => recordFolder(rootFolder, googleAttemptType),
);

const currentAttempt = (path: string) =>
  Effect.gen(function* () {
    const live = yield* readCurrentNote(path);
    const current = googleAttemptType.decode(live);
    const content = decodeBody(live.body);
    if (current.kind !== "editable" || current.issues.length > 0 || content._tag === "None") {
      return yield* Effect.fail(googleError("journal"));
    }
    const parsed = googleAttemptType.parse(current.values);
    if (Result.isFailure(parsed)) return yield* Effect.fail(googleError("journal"));
    const values = parsed.success;
    const summary: GoogleAttempt = {
      id: current.id,
      service: values.service,
      account: values.account,
      community: values.community_id,
      title: values.title,
      recipients: values.recipients,
      stamp: values.attempted_at,
      status: values.status === "pending" ? "unknown" : values.status,
      files: content.value.files,
      ...(values.message_id === undefined ? {} : { messageId: values.message_id }),
      ...(values.reference === undefined ? {} : { reference: values.reference }),
    };
    return { live, values, content: content.value, summary };
  });

const hasAttemptFileName = (path: string): boolean =>
  path.endsWith(".md") &&
  parseRecordId(path.slice(path.lastIndexOf("/") + 1, -3))?.type === googleAttemptType.type;

export const attempts = (pending: Map<string, Note>) =>
  Effect.gen(function* () {
    const store = yield* NoteStore;
    const notes = (yield* store.list).filter(isAttempt);
    for (const { frontmatter } of notes) {
      const id = frontmatter["id"];
      if (typeof id === "string") pending.delete(id);
    }
    // The vault's file tree is available even when Obsidian has not yet indexed a reservation.
    const disk = yield* VaultFiles.use((vault) => vault.listPaths);
    const paths = new Set([
      ...notes.map(({ path }) => path),
      ...[...pending.values()].map(({ path }) => path),
      ...disk.filter(hasAttemptFileName),
    ]);
    const found = yield* Effect.forEach(paths, currentAttempt, { concurrency: 4 });
    const ids = new Set(found.map(({ summary }) => summary.id));
    if (ids.size !== found.length) return yield* Effect.fail(googleError("journal"));
    return found;
  });

export const unresolvedAttempt = ({ status }: GoogleAttempt) =>
  status === "unknown" || status === "partial";

export const assertResolved = (
  entries: Effect.Success<ReturnType<typeof attempts>>,
  { sourceId, communityId }: GoogleBasis,
  service: GoogleService,
) =>
  entries.some(
    ({ values, summary }) =>
      values.source_id === sourceId &&
      values.community_id === communityId &&
      values.service === service &&
      unresolvedAttempt(summary),
  )
    ? Effect.fail(googleError("unresolved"))
    : Effect.void;

export const reserveAttempt = (
  pending: Map<string, Note>,
  preview: GooglePreview,
  basis: GoogleBasis,
  account: GoogleCredentials,
) =>
  Effect.gen(function* () {
    const store = yield* NoteStore;
    const folder = yield* attemptFolder;
    if ((yield* store.unreadable(folder)).length !== 0)
      return yield* Effect.fail(googleError("journal"));
    const stamp = new Date(yield* Clock.currentTimeMillis).toISOString();
    const values = googleAttemptType.parse({
      service: preview.service,
      status: "pending",
      community_id: basis.communityId,
      source_id: basis.sourceId,
      title: preview.title,
      account: account.email,
      account_subject: account.subject,
      recipients: preview.recipients,
      attempted_at: stamp,
      message_id: preview.messageId,
    });
    if (Result.isFailure(values)) return yield* Effect.fail(googleError("journal"));
    const content = {
      text: preview.text,
      cc: preview.cc,
      bcc: preview.bcc,
      files: [],
      reviewedFiles: basis.files.map(({ name, digest }) => ({ name, digest })),
    };
    const note = yield* store.create({
      folder,
      name: preview.id,
      frontmatter: googleAttemptType.newFrontmatter(preview.id, values.success),
      exactName: true,
      body: JSON.stringify(content, null, 2),
    });
    pending.set(preview.id, note);
    return yield* currentAttempt(note.path);
  });

type AttemptRecord = Effect.Success<ReturnType<typeof currentAttempt>>;
type Outcome = {
  readonly status: GoogleAttemptStatus;
  readonly files: readonly (typeof DriveFile.Type)[];
  readonly reference?: string;
};

export const recordOutcome = (
  pending: Map<string, Note>,
  record: AttemptRecord,
  outcome: Outcome,
) =>
  Effect.gen(function* () {
    const { live, summary, content } = record;
    const body = JSON.stringify({ ...content, files: outcome.files }, null, 2);
    if (decodeBody(body)._tag === "None") return yield* Effect.fail(googleError("journal"));
    const patch = {
      status: outcome.status,
      ...(outcome.reference === undefined ? {} : { reference: outcome.reference }),
    };
    const updated = yield* NoteStore.use((store) =>
      store.update(
        live.path,
        (frontmatter, currentBody) =>
          Equal.equals(frontmatter, live.frontmatter) && currentBody === live.body
            ? Result.succeed({ set: patch })
            : Result.fail(googleError("journal")),
        () => body,
      ),
    );
    pending.set(summary.id, updated);
    return { ...summary, ...outcome };
  });

export const gmailOutcome = (result: GoogleWrite): Outcome => ({
  status: result.status,
  files: [],
  ...(result.status === "confirmed" ? { reference: result.value.id } : {}),
});

const driveFile = ({
  name,
  target,
  upload,
  permissions,
  accessVerified,
  link,
}: DriveTransferResult) => ({
  name,
  ...(target === undefined
    ? {}
    : {
        target: {
          status: target.status,
          ...(target.status === "confirmed" ? { reference: target.value.id } : {}),
        },
      }),
  upload: upload.status,
  ...(upload.status === "confirmed" ? { reference: upload.value.id } : {}),
  permissions: permissions.map(({ recipient, result }) => ({
    recipient,
    status: result.status,
    ...(result.status === "confirmed" ? { reference: result.value.id } : {}),
  })),
  ...(accessVerified && link !== undefined ? { link } : {}),
});

const driveStatus = (results: readonly DriveTransferResult[]): GoogleAttemptStatus => {
  if (results.length === 0) return "unknown";
  if (results.every(({ accessVerified }) => accessVerified)) return "confirmed";
  if (results.some(({ upload }) => upload.status === "confirmed")) return "partial";
  return results.some(
    ({ upload, target }) => upload.status === "unknown" || target?.status === "unknown",
  )
    ? "unknown"
    : "failed";
};

export const driveOutcome = (results: readonly DriveTransferResult[]): Outcome => ({
  status: driveStatus(results),
  files: results.map(driveFile),
});
