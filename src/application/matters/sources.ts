import { Effect, Result } from "effect";
import { communityList } from "../communities";
import {
  NO_SHORT_CODE_FOLDER,
  fileLink,
  filedName,
  linkedPath,
  sourceType,
  sourceValues,
  validateSource,
  type SourceFieldIssue,
  type SourceFields,
  type SourceInput,
  type SourceKind,
} from "../../domain/matters";
import type { MissingReference, RecordIssue } from "../../domain/notes";
import {
  LocalFiles,
  NoteStore,
  VaultFiles,
  defineRecords,
  recordFolder,
  sha256,
  type PickedFile,
  type RecordRow,
} from "../notes";
import { SettingsService, today } from "../shell";
import { InvalidSourceError, SourceCaptureRecoveryError } from "./errors";
import { matterCommunities } from "./list";
import { withOriginalRetentionPermit } from "./private-content-decision";

/** An issue of a source field: the codec's, the rules', or a missing community or matter. */
export type SourceIssue =
  SourceFieldIssue | (MissingReference & { readonly key: "community_id" | "matter_ids" });

/** An issue of a source note: of the note as a whole, or of one field (by key). */
export type SourceNoteIssue = RecordIssue | SourceIssue;

/** One source note as the screen shows it. */
export type Source = RecordRow<SourceFields, SourceIssue>;

/** The newest day first; one without a day last. */
const byDay = (a: Source, b: Source): number =>
  (b.values.received_on ?? "").localeCompare(a.values.received_on ?? "");

/**
 * The source records (ADR 0007, PBI-11): named and filed by their subject in `<rootFolder>/
 * Quellen/`, the newest first. A source is never deleted; its originals stay unchanged.
 */
const sourceRecords = defineRecords({
  type: sourceType,
  title: "subject",
  fallbackName: () => "Quelle",
  log: "sources",
  issue: (issue): SourceIssue => issue as SourceIssue,
  between: (sources) => sources.toSorted(byDay),
});

/** The sources now, for `useStream`. Never suspends. */
export const sourceList = sourceRecords.list;

/** The sources: the current list first, then each change. */
export const sourceListChanges = sourceRecords.changes;

/** What a capture needs to place its originals: the community, the kind, the subject, the day. */
export type Filing = {
  readonly community_id: string;
  readonly kind: SourceKind;
  readonly subject: string;
  readonly received_on: string;
};

/** Where the originals of a source go: `<rootFolder>/Quellen/<short code>/`. */
const folderOf = (community: string) =>
  Effect.gen(function* () {
    const { rootFolder } = yield* (yield* SettingsService).current;
    const { records } = yield* communityList;
    const code =
      records.find((each) => each.id === community)?.values.short_code ?? NO_SHORT_CODE_FOLDER;
    return `${recordFolder(rootFolder, sourceType)}/${code}`;
  });

/** The filed names of `files` on `day` (WCS filing rule). */
const filedNames = (filing: Filing, day: string, files: readonly { readonly name: string }[]) =>
  files.map((file) => filedName(day, filing.kind, filing.subject.trim(), file.name));

/** The day of a capture: the day it was received, else today. */
const dayOf = (filing: Filing) =>
  filing.received_on.trim() === "" ? today : Effect.succeed(filing.received_on.trim());

/**
 * The vault paths the originals `files` would get (PBI-11 criterion 5), shown before saving: in
 * the community's sources folder, named by the filing rule, never over a file that is there.
 */
export const plannedPaths = (filing: Filing, files: readonly { readonly name: string }[]) =>
  Effect.gen(function* () {
    if (files.length === 0 || filing.community_id === "") return [];
    const folder = yield* folderOf(filing.community_id);
    const names = filedNames(filing, yield* dayOf(filing), files);
    const store = yield* VaultFiles;
    const planned: string[] = [];
    // One after another, as the capture writes them: each planned path counts as taken.
    for (const name of names) planned.push(yield* store.freePath(folder, name, planned));
    return planned;
  });

/** Whether every picked file can be moved, not only copied: on the desktop, with a path. */
export const canMove = (files: readonly PickedFile[]) =>
  Effect.flatMap(LocalFiles, (local) =>
    Effect.map(
      Effect.forEach(files, (file) => local.movable(file)),
      (each) => each.length > 0 && each.every(Boolean),
    ),
  );

/** A capture as the dialog holds it (PBI-11). */
export type Capture = {
  readonly input: SourceInput;
  /** The message text or the note of a conversation: the note's body. */
  readonly text: string;
  readonly files: readonly PickedFile[];
  /** Move the originals into the vault instead of copying them (desktop only). */
  readonly move: boolean;
};

type Original = { readonly file: PickedFile; readonly name: string };

/** Freezes the validated submission and filing names for this capture's lifetime. */
export const prepareSourceCapture = (capture: Capture) =>
  Effect.gen(function* () {
    const issues = validateSource(capture.input, { matterCommunities: yield* matterCommunities });
    if (issues.length > 0) return yield* Effect.fail(new InvalidSourceError({ issues }));
    const draft = sourceValues(capture.input);
    const filing = capture.input as unknown as Filing;
    const folder = yield* folderOf(filing.community_id);
    const names = filedNames(filing, yield* dayOf(filing), capture.files);
    const originals = capture.files.map((file, index): Original => ({
      file: { ...file, bytes: Uint8Array.from(file.bytes) },
      name: names[index] ?? file.name,
    }));
    return { draft, folder, originals, text: capture.text, move: capture.move };
  });

export type PreparedSourceCapture = Effect.Success<ReturnType<typeof prepareSourceCapture>>;

/** Creates the note with its text and all original links in one write. */
export const writeSourceNote = (capture: PreparedSourceCapture, paths: readonly string[]) =>
  Effect.gen(function* () {
    const { draft, text } = capture;
    const values = sourceType.parse({
      ...draft,
      files: [...(draft.files ?? []), ...paths.map(fileLink)],
    });
    if (Result.isFailure(values)) {
      return yield* Effect.die(new Error("validateSource passed values the source type rejects."));
    }
    const trimmed = text.trim();
    const body = trimmed === "" ? undefined : `${trimmed.replace(/\r?\n/g, "\n")}\n`;
    return yield* sourceRecords.create(values.success, body);
  });

export const unchangedSourceCopy = (file: PickedFile, path: string) =>
  Effect.gen(function* () {
    const bytes = yield* VaultFiles.use((vault) => vault.read(path));
    if (bytes === undefined || (yield* sha256(bytes)) !== (yield* sha256(file.bytes)))
      return yield* Effect.fail(new SourceCaptureRecoveryError({ reason: "changed-copy" }));
  });

export const moveSourceOriginal = (file: PickedFile, path: string) =>
  Effect.andThen(
    unchangedSourceCopy(file, path),
    LocalFiles.use((local) => local.remove(file)),
  );

/** The one-shot capture used by callers that do not have a matter recovery session. */
export const captureSource = (capture: Capture) =>
  Effect.gen(function* () {
    const plan = yield* prepareSourceCapture(capture);
    const store = yield* VaultFiles;
    const copies = yield* Effect.forEach(plan.originals, ({ file, name }) =>
      Effect.map(store.write(plan.folder, name, file.bytes), (path) => ({ file, path })),
    );
    const note = yield* writeSourceNote(
      plan,
      copies.map(({ path }) => path),
    );
    if (plan.move) {
      yield* Effect.forEach(
        copies,
        ({ path, file }) => withOriginalRetentionPermit(moveSourceOriginal(file, path)),
        { discard: true },
      );
    }
    return note;
  });

const IMAGE = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;

/** An original of a source as the matter's file shows it (criterion 6). */
type SourceFile = {
  readonly path: string;
  readonly name: string;
  readonly missing: boolean;
  /** Where the view shows an image from; none for another file or a missing one. */
  readonly image: string | undefined;
};

/** The originals of `source`, each with whether it is there and, for an image, its address. */
export const sourceFiles = (source: Source) =>
  Effect.gen(function* () {
    const store = yield* VaultFiles;
    return yield* Effect.forEach(source.values.files ?? [], (entry) =>
      Effect.gen(function* () {
        const linked = linkedPath(entry);
        const path = (yield* store.resolve(linked, source.path)) ?? linked;
        const url = yield* store.resourceUrl(path);
        const file: SourceFile = {
          path,
          name: path.slice(path.lastIndexOf("/") + 1),
          missing: url === undefined,
          image: url !== undefined && IMAGE.test(path) ? url : undefined,
        };
        return file;
      }),
    );
  });

/** The message text of `source`: its note's body as the file holds it. */
export const sourceText = (source: Source) =>
  Effect.flatMap(NoteStore, (store) => store.readBody(source.path));

/** Opens an original in a new Obsidian tab. */
export const openSourceFile = (path: string) =>
  Effect.flatMap(VaultFiles, (store) => store.open(path));
