import { Context, Effect, Equal, Layer, Semaphore } from "effect";
import { clashKey } from "../../domain/notes";
import { SettingsService } from "../shell";
import { WorkspaceRestoreError, type WorkspaceRestoreReason } from "./errors";
import { VaultFiles } from "./ports";
import { sha256 } from "./sha256";
import { readBackupArchive } from "./workspace-restore-archive";

type Backup = Effect.Success<ReturnType<typeof readBackupArchive>>;
type BackupFile = Backup["files"][number];

export type WorkspaceRestorePreview = {
  readonly root: string;
  readonly createdOn: string;
  readonly total: number;
  readonly present: readonly string[];
  readonly missing: Backup["missing"];
  readonly digest: string;
};

class WorkspaceRestoreWrites extends Context.Service<WorkspaceRestoreWrites, Semaphore.Semaphore>()(
  "weg-manager/application/WorkspaceRestoreWrites",
) {}

export const workspaceRestoreLayer = Layer.effect(WorkspaceRestoreWrites, Semaphore.make(1));

const fail = (reason: WorkspaceRestoreReason) => Effect.fail(new WorkspaceRestoreError({ reason }));

const existingFile = (file: BackupFile) =>
  VaultFiles.use((vault) =>
    Effect.gen(function* () {
      const target = yield* vault.restoreTarget(file.path);
      if (target === "missing") return [];
      if (target === "blocked") return yield* fail("destination");
      const bytes = yield* vault.read(file.path);
      if (bytes === undefined || (yield* sha256(bytes)) !== file.sha256)
        return yield* fail("destination");
      return [file.path];
    }),
  );

const verifiedRestore = (bytes: Uint8Array) =>
  Effect.gen(function* () {
    const backup = yield* readBackupArchive(bytes).pipe(
      Effect.mapError(() => new WorkspaceRestoreError({ reason: "archive" })),
    );
    const { rootFolder } = yield* SettingsService.use(({ current }) => current);
    if (clashKey(rootFolder) !== clashKey(backup.root)) return yield* fail("root");

    const paths = new Set(backup.files.map(({ path }) => path));
    if (!(yield* VaultFiles.use((vault) => vault.hasOnlyVisiblePaths(paths))))
      return yield* fail("destination");
    const present = (yield* Effect.forEach(backup.files, existingFile, { concurrency: 4 })).flat();
    return {
      preview: {
        root: backup.root,
        createdOn: backup.createdOn,
        total: backup.files.length,
        present,
        missing: backup.missing,
        digest: backup.digest,
      } satisfies WorkspaceRestorePreview,
      files: backup.files,
    };
  });

/** Fully validates the archive and the target vault before the user can confirm writes. */
export const previewWorkspaceRestore = (bytes: Uint8Array) =>
  Effect.map(verifiedRestore(bytes), ({ preview }) => preview);

/** Creates only missing files, so a failed run can resume after the user checks a new preview. */
export const restoreWorkspaceBackup = (
  bytes: Uint8Array,
  reviewed: WorkspaceRestorePreview,
  confirmed: boolean,
) =>
  WorkspaceRestoreWrites.use((lock) =>
    lock.withPermit(
      Effect.gen(function* () {
        if (!confirmed) return yield* fail("unconfirmed");
        const { preview, files } = yield* verifiedRestore(bytes);
        if (preview.digest !== reviewed.digest || !Equal.equals(preview.present, reviewed.present))
          return yield* fail("changed");

        const present = new Set(preview.present);
        const pending = files.filter(({ path }) => !present.has(path));
        const vault = yield* VaultFiles;
        yield* Effect.forEach(
          pending,
          ({ path, bytes: contents }) =>
            vault
              .restoreFile(path, contents)
              .pipe(Effect.mapError(() => new WorkspaceRestoreError({ reason: "interrupted" }))),
          { discard: true },
        );
        return { restored: pending.length };
      }),
    ),
  );
