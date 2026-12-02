import { Effect, Layer, Result } from "effect";
import { FileSystemAdapter, Platform, normalizePath, type App, type TFile } from "obsidian";
import {
  LocalFileRemoveError,
  LocalFiles,
  NoteNotFoundError,
  VaultFiles,
  sha256,
  type PickedFile,
} from "../../../application/notes";
import {
  planNewFile,
  trashCommand,
  vaultFolder,
  writeCommand,
} from "../../../application/notes/adapter";
import { VaultReadError } from "../../../application/shell";
import { localOriginals } from "./local-originals";
import { originalBacklinks } from "./original-backlinks";
import { openInTab, vaultTree } from "./vault-tree";
import { workspaceRestoreFiles } from "./workspace-restore-files";

const readBinary = (app: App, file: TFile) =>
  Effect.tryPromise({
    try: async () => new Uint8Array(await app.vault.readBinary(file)),
    catch: (cause) => new VaultReadError({ cause }),
  });

const localTrash = (app: App, trashed: WeakSet<TFile>) => (path: string, digest: string) =>
  Effect.gen(function* () {
    const canonical = normalizePath(path);
    const file = app.vault.getFileByPath(canonical);
    if (file === null || file.extension.toLowerCase() === "md") return false;
    if (trashed.has(file)) return false;
    const { mtime, size } = file.stat;
    const currentDigest = yield* Effect.flatMap(readBinary(app, file), sha256);
    if (currentDigest !== digest || file.stat.mtime !== mtime || file.stat.size !== size)
      return false;
    if (app.vault.getFileByPath(canonical) !== file) return false;
    // This command explicitly moves to recoverable local trash, independent of the Delete setting.
    yield* trashCommand(() => app.vault.adapter.trashLocal(canonical));
    trashed.add(file);
    return true;
  });

/**
 * The `VaultFiles` on Obsidian (ADR 0007, amendment 26.11.2026): adds a file only through
 * `vault.createFolder` and `vault.createBinary`, on the first free path, so nothing is ever
 * overwritten; shows a file through `vault.getResourcePath` and opens it in a new tab.
 */
export const vaultFilesLayer = (app: App): Layer.Layer<VaultFiles> => {
  const { vault } = app;
  const trashed = new WeakSet<TFile>();
  // The adapter moves the bytes before the vault watcher retires the old file object.
  const active = (file: TFile | null) => (file !== null && !trashed.has(file) ? file : null);
  const { siblingsOf, foldersIn } = vaultTree(vault);
  const plan = (folder: string, name: string, planned: readonly string[] = []) =>
    planNewFile(folder, name, normalizePath, siblingsOf, foldersIn, planned);
  const fileAt = (path: string) => active(vault.getFileByPath(normalizePath(path)));

  return Layer.succeed(VaultFiles)({
    ...workspaceRestoreFiles(vault),
    folderPath: (folder) =>
      Effect.try({
        try: () => vaultFolder(normalizePath(folder), foldersIn),
        catch: (cause) => new VaultReadError({ cause }),
      }),
    listPaths: Effect.try({
      try: () =>
        vault
          .getFiles()
          .filter((file) => !trashed.has(file))
          .map(({ path }) => path)
          .toSorted(),
      catch: (cause) => new VaultReadError({ cause }),
    }),
    exists: (path) => Effect.sync(() => fileAt(path) !== null),
    read: (path) =>
      Effect.suspend(() => {
        const file = fileAt(path);
        if (file === null) return Effect.succeed(undefined);
        return readBinary(app, file);
      }),
    resolve: (linkpath, from) =>
      Effect.sync(
        () => active(app.metadataCache.getFirstLinkpathDest(linkpath, normalizePath(from)))?.path,
      ),
    originalBacklinks: (path) => originalBacklinks(app, path),
    trashOriginal: localTrash(app, trashed),
    freePath: (folder, name, planned) =>
      Effect.map(plan(folder, name, planned), ({ path }) => path),
    write: (folder, name, bytes) =>
      Effect.flatMap(plan(folder, name), (planned) =>
        writeCommand(async () => {
          if (planned.folder !== "/" && vault.getFolderByPath(planned.folder) === null) {
            await vault.createFolder(planned.folder);
          }
          const copy = bytes.slice();
          await vault.createBinary(planned.path, copy.buffer);
          return Result.succeed(planned.path);
        }),
      ),
    resourceUrl: (path) =>
      Effect.sync(() => {
        const file = fileAt(path);
        return file === null ? undefined : vault.getResourcePath(file);
      }),
    open: (path) =>
      Effect.suspend(() => {
        const file = fileAt(path);
        if (file === null) return Effect.fail(new NoteNotFoundError());
        return Effect.tryPromise(openInTab(app, file));
      }),
  });
};

/** What the desktop app gives a plugin of Electron and Node, if anything. */
type DesktopRequire = (module: "electron" | "fs" | "path") => unknown;
type Electron = { readonly webUtils?: { getPathForFile(file: File): string } };
type FileSystem = Pick<typeof import("node:fs"), "promises">;
type Paths = Parameters<typeof localOriginals>[2];

/** The path of a picked `File` on the desktop: Electron's `webUtils`, else the legacy `path`. */
const pathOf = (handle: unknown, load: DesktopRequire | undefined): string | undefined => {
  if (!(handle instanceof File) || load === undefined) return undefined;
  const electron = load("electron") as Electron;
  const path = electron.webUtils?.getPathForFile(handle) ?? (handle as { path?: string }).path;
  return path === undefined || path === "" ? undefined : path;
};

/**
 * The `LocalFiles` on Obsidian (PBI-11): only the desktop app can remove a picked file, through
 * Node's `fs`, and only one the system gives a path for; on mobile a move is not offered.
 */
export const localFilesLayer = (app: App): Layer.Layer<LocalFiles> =>
  Layer.sync(LocalFiles)(() => {
    const load = Platform.isDesktopApp
      ? (window as { require?: DesktopRequire }).require
      : undefined;
    const adapter = app.vault.adapter;
    const originals =
      load !== undefined && adapter instanceof FileSystemAdapter
        ? localOriginals(
            adapter.getBasePath(),
            (load("fs") as FileSystem).promises,
            load("path") as Paths,
          )
        : undefined;
    return {
      movable: (file: PickedFile) =>
        Effect.promise(async () => {
          const path = pathOf(file.handle, load);
          return (
            originals !== undefined &&
            path !== undefined &&
            (await originals.movable(path).catch(() => false))
          );
        }),
      remove: (file: PickedFile) =>
        Effect.tryPromise({
          try: async () => {
            const path = pathOf(file.handle, load);
            if (path === undefined || originals === undefined)
              throw new Error("No path to remove.");
            await originals.remove(path, file.bytes);
          },
          catch: (cause) => new LocalFileRemoveError({ cause }),
        }),
    };
  });
