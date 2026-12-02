import { Effect, Result } from "effect";
import { describe, expect, it } from "vitest";
import type { AppServices } from "../../../../src/application/app-services";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import {
  NotePathTakenError,
  VaultFiles,
  previewWorkspaceRestore,
  readWorkspaceBackup,
  restoreWorkspaceBackup,
  saveWorkspaceBackup,
} from "../../../../src/application/notes";
import { DEFAULT_SETTINGS, encodeSettings } from "../../../../src/domain/shell";
import { testAdapters } from "../../../support/adapters";

const ROOT = "WEG Manager";
const NOTE = "Verschoben/Quelle.md";
const ORIGINAL = "Belege/Öl.pdf";
const CONTENT = new TextEncoder().encode(
  '\uFEFF---\r\nschema: weg-manager.source/v1\r\nfiles: ["[[Öl.pdf]]", "[[Fehlt.pdf]]"]\r\n---\r\n[[Belege/Öl.pdf]]\r\n',
);
const BINARY = Uint8Array.of(0, 3, 255);

const fixture = async () => {
  const { adapters, files } = testAdapters({ today: "2026-12-01" });
  const layer = appServicesLayer(adapters, { language: "de", developmentMode: false });
  const run = <A, E>(work: Effect.Effect<A, E, AppServices>) =>
    Effect.runPromise(work.pipe(Effect.provide(layer)));
  files.seed(NOTE, CONTENT);
  files.seed(ORIGINAL, BINARY);
  const { path } = await run(Effect.flatMap(readWorkspaceBackup, saveWorkspaceBackup));
  const bytes = files.bytes(path);
  if (bytes === undefined) throw new Error("Missing test backup");
  for (const existing of files.paths()) files.remove(existing);
  return { files, bytes, run };
};

describe("workspace restore", () => {
  it("previews the original paths and missing originals, then restores raw bytes only after confirmation", async () => {
    const { files, bytes, run } = await fixture();
    const preview = await run(previewWorkspaceRestore(bytes));
    expect(preview).toMatchObject({
      root: ROOT,
      createdOn: "2026-12-01",
      total: 2,
      present: [],
      missing: [{ from: NOTE, target: "Fehlt.pdf" }],
    });
    expect(files.paths()).toEqual([]);
    await expect(
      run(Effect.flip(restoreWorkspaceBackup(bytes, preview, false))),
    ).resolves.toMatchObject({ _tag: "WorkspaceRestoreError", reason: "unconfirmed" });
    expect(files.paths()).toEqual([]);
    await expect(run(restoreWorkspaceBackup(bytes, preview, true))).resolves.toEqual({
      restored: 2,
    });
    expect(files.paths()).toEqual([ORIGINAL, NOTE]);
    expect(files.bytes(NOTE)).toEqual(CONTENT);
    expect(files.bytes(ORIGINAL)).toEqual(BINARY);
  });

  it("refuses an occupied vault and preserves files with changed bytes", async () => {
    const { files, bytes, run } = await fixture();
    files.seed("Privat/Fremd.md");
    await expect(run(Effect.flip(previewWorkspaceRestore(bytes)))).resolves.toMatchObject({
      _tag: "WorkspaceRestoreError",
      reason: "destination",
    });
    files.remove("Privat/Fremd.md");
    const different = BINARY.slice();
    different[0] = 100;
    files.seed(ORIGINAL, different);
    await expect(run(Effect.flip(previewWorkspaceRestore(bytes)))).resolves.toMatchObject({
      _tag: "WorkspaceRestoreError",
      reason: "destination",
    });
    expect(files.paths()).toEqual([ORIGINAL]);
    expect(files.bytes(ORIGINAL)).toEqual(different);
  });

  it("requires a fresh preview when an exact archive file arrives after review", async () => {
    const { files, bytes, run } = await fixture();
    const preview = await run(previewWorkspaceRestore(bytes));
    files.seed(ORIGINAL, BINARY);
    await expect(
      run(Effect.flip(restoreWorkspaceBackup(bytes, preview, true))),
    ).resolves.toMatchObject({ _tag: "WorkspaceRestoreError", reason: "changed" });
    expect(files.paths()).toEqual([ORIGINAL]);
    const fresh = await run(previewWorkspaceRestore(bytes));
    expect(fresh.present).toEqual([ORIGINAL]);
    await expect(run(restoreWorkspaceBackup(bytes, fresh, true))).resolves.toEqual({ restored: 1 });
    expect(files.bytes(NOTE)).toEqual(CONTENT);
  });

  it("checks the set root and never writes an unreadable or different archive", async () => {
    const { bytes, files, run } = await fixture();
    const target = testAdapters({
      store: { initial: encodeSettings({ ...DEFAULT_SETTINGS, rootFolder: "Anderer Ordner" }) },
    });
    const layer = appServicesLayer(target.adapters, { language: "de", developmentMode: false });
    await expect(
      Effect.runPromise(Effect.flip(previewWorkspaceRestore(bytes)).pipe(Effect.provide(layer))),
    ).resolves.toMatchObject({ reason: "root" });
    expect(target.files.paths()).toEqual([]);

    const preview = await run(previewWorkspaceRestore(bytes));
    await expect(
      run(Effect.flip(restoreWorkspaceBackup(bytes.subarray(0, 20), preview, true))),
    ).resolves.toMatchObject({ reason: "archive" });
    await expect(
      run(Effect.flip(restoreWorkspaceBackup(bytes, { ...preview, digest: "different" }, true))),
    ).resolves.toMatchObject({ reason: "changed" });
    expect(files.paths()).toEqual([]);
  });

  it("serializes confirmations against the same target", async () => {
    const { bytes, files, run } = await fixture();
    const preview = await run(previewWorkspaceRestore(bytes));
    const restore = Effect.result(restoreWorkspaceBackup(bytes, preview, true));
    const results = await run(Effect.all([restore, restore], { concurrency: 2 }));
    expect(results.filter(Result.isSuccess).map(({ success }) => success)).toEqual([
      { restored: 2 },
    ]);
    expect(results.filter(Result.isFailure).map(({ failure }) => failure)).toMatchObject([
      { reason: "changed" },
    ]);
    expect(files.paths()).toEqual([ORIGINAL, NOTE]);
  });

  it("preserves created files on failure and resumes by creating only the remaining files", async () => {
    const { files, bytes, run } = await fixture();
    const preview = await run(previewWorkspaceRestore(bytes));
    const interrupted = VaultFiles.use((vault) =>
      restoreWorkspaceBackup(bytes, preview, true).pipe(
        Effect.provideService(VaultFiles, {
          ...vault,
          restoreFile: (path, data) =>
            path === NOTE ? Effect.fail(new NotePathTakenError()) : vault.restoreFile(path, data),
        }),
      ),
    );
    await expect(run(Effect.flip(interrupted))).resolves.toMatchObject({
      _tag: "WorkspaceRestoreError",
      reason: "interrupted",
    });
    expect(files.paths()).toEqual([ORIGINAL]);
    expect(files.bytes(ORIGINAL)).toEqual(BINARY);
    const fresh = await run(previewWorkspaceRestore(bytes));
    expect(fresh.present).toEqual([ORIGINAL]);
    await expect(run(restoreWorkspaceBackup(bytes, fresh, true))).resolves.toEqual({ restored: 1 });
    expect(files.bytes(NOTE)).toEqual(CONTENT);
  });
});
