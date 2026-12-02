import { Effect, Equal } from "effect";
import { hasSafeRestoreLayout, isRecordFrontmatter, isSafeRestorePath } from "../../domain/notes";
import { today } from "../shell";
import {
  InvalidArchiveError,
  WorkspaceBackupChangedError,
  WorkspaceBackupEmptyError,
} from "./errors";
import { NoteStore, VaultFiles } from "./ports";
import { sha256 } from "./sha256";
import {
  readWorkspaceBackupScope,
  workspaceBackupFolder,
  type WorkspaceBackupPreview,
} from "./workspace-backup-scope";
import { zipArchive } from "./zip-archive";

const encoder = new TextEncoder();
const payloadPath = (path: string, index: number) => {
  const slot = String(index + 1).padStart(8, "0");
  const kind = /\.md$/i.test(path) ? "md" : "bin";
  return `files/${slot}.${kind}`;
};

const captureFile = (file: string, index: number) =>
  Effect.gen(function* () {
    const bytes = yield* VaultFiles.use((vault) => vault.read(file));
    if (bytes === undefined) return yield* Effect.fail(new WorkspaceBackupChangedError());
    const entry = payloadPath(file, index);
    const managed =
      /\.md$/i.test(file) && isRecordFrontmatter((yield* NoteStore).backupFrontmatter(bytes));
    return {
      managed,
      payload: { path: entry, bytes },
      metadata: { path: file, entry, size: bytes.length, sha256: yield* sha256(bytes) },
    };
  });

const assertScope = (preview: WorkspaceBackupPreview) =>
  Effect.gen(function* () {
    const current = yield* readWorkspaceBackupScope;
    if (!Equal.equals(current.preview, preview))
      return yield* Effect.fail(new WorkspaceBackupChangedError());
    return current;
  });

/** Copies raw bytes into a local ZIP. A changed scope requires another preview before writing. */
export const saveWorkspaceBackup = (preview: WorkspaceBackupPreview) =>
  Effect.gen(function* () {
    const before = yield* assertScope(preview);
    const { root, files, missing } = before.preview;
    if (files.length === 0) return yield* Effect.fail(new WorkspaceBackupEmptyError());
    if (!isSafeRestorePath(root) || !hasSafeRestoreLayout(files))
      return yield* Effect.fail(new InvalidArchiveError());
    const day = yield* today;
    const captures = yield* Effect.forEach(files, captureFile, { concurrency: 4 });
    const after = yield* assertScope(preview);
    const captured = new Map(
      captures
        .filter(({ managed }) => managed)
        .map(({ metadata }) => [metadata.path, metadata.sha256]),
    );
    if (
      !Equal.equals(before.managed, after.managed) ||
      captured.size !== before.managed.length ||
      !before.managed.every(({ path, digest }) => captured.get(path) === digest)
    ) {
      return yield* Effect.fail(new WorkspaceBackupChangedError());
    }
    const manifest = {
      schema: "weg-manager.backup/v1",
      root_folder: root,
      created_on: day,
      files: captures.map(({ metadata }) => metadata),
      missing_references: missing,
    };
    const archive = yield* zipArchive([
      {
        path: "backup-manifest.json",
        bytes: encoder.encode(JSON.stringify(manifest, null, 2) + "\n"),
      },
      ...captures.map(({ payload }) => payload),
    ]);
    const vault = yield* VaultFiles;
    const path = yield* vault.write(workspaceBackupFolder(root), `WEG-Manager-${day}.zip`, archive);
    return { path };
  });
