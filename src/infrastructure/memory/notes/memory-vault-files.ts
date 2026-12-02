import { Effect, Layer } from "effect";
import {
  LocalFileRemoveError,
  LocalFiles,
  NoteNotFoundError,
  NotePathTakenError,
  VaultFiles,
  sha256,
  type OriginalBacklink,
  type PickedFile,
  type RestoreTarget,
} from "../../../application/notes";
import { planNewFile, vaultFolder } from "../../../application/notes/adapter";
import { hasRestoreAlias, isSafeRestorePath, restorePathPrefixes } from "../../../domain/notes";
import { normalizePath } from "./normalize-path";

/** The folder a path lies in; `/` for the vault root. */
const parentOf = (path: string) => {
  const slash = path.lastIndexOf("/");
  return slash < 0 ? "/" : path.slice(0, slash);
};

/**
 * In-memory `VaultFiles` for tests and the harness, beside the in-memory notes: files by path,
 * `seed` puts one there as a person would, `bytes` reads one, `opened` lists what was opened.
 * Its folders are the folders of its files.
 */
export const memoryVaultFiles = (readNote?: (path: string) => Uint8Array | undefined) => {
  const files = new Map<string, Uint8Array>();
  const opened: string[] = [];
  const trash = new Map<string, Uint8Array>();
  const backlinks = new Map<string, OriginalBacklink[]>();
  const siblingsOf = (folder: string) => {
    const children = new Set<string>();
    for (const path of files.keys()) {
      let child = path;
      while (parentOf(child) !== folder && parentOf(child) !== "/") child = parentOf(child);
      if (parentOf(child) === folder) children.add(child);
    }
    return [...children];
  };
  const foldersIn = (folder: string) => siblingsOf(folder).filter((path) => !files.has(path));
  const plan = (folder: string, name: string, planned: readonly string[] = []) =>
    planNewFile(folder, name, normalizePath, siblingsOf, foldersIn, planned);
  const restoreTarget = (path: string): RestoreTarget => {
    if (!isSafeRestorePath(path) || normalizePath(path) !== path) return "blocked";
    for (const prefix of restorePathPrefixes(path)) {
      const entries = siblingsOf(parentOf(prefix));
      if (hasRestoreAlias(entries, prefix)) return "blocked";
      if (!entries.includes(prefix)) return "missing";
      const file = files.has(prefix);
      if (prefix === path) return file ? "file" : "blocked";
      if (file) return "blocked";
    }
    return "blocked";
  };
  const layer = Layer.succeed(VaultFiles)({
    folderPath: (folder) => Effect.sync(() => vaultFolder(normalizePath(folder), foldersIn)),
    listPaths: Effect.sync(() => [...files.keys()].toSorted()),
    exists: (path) => Effect.sync(() => files.has(normalizePath(path))),
    read: (path) => Effect.sync(() => files.get(normalizePath(path))?.slice() ?? readNote?.(path)),
    // As Obsidian: the exact path, else the one file whose name the link names.
    resolve: (linkpath) =>
      Effect.sync(() => {
        const exact = normalizePath(linkpath);
        if (files.has(exact)) return exact;
        const named = [...files.keys()].filter((path) => path.endsWith(`/${exact}`));
        return named.length === 1 ? named[0] : undefined;
      }),
    originalBacklinks: (path) => Effect.sync(() => [...(backlinks.get(normalizePath(path)) ?? [])]),
    trashOriginal: (path, digest) =>
      Effect.gen(function* () {
        const canonical = normalizePath(path);
        const original = files.get(canonical);
        if (/\.md$/i.test(canonical) || original === undefined) return false;
        if ((yield* sha256(original)) !== digest || files.get(canonical) !== original) return false;
        files.delete(canonical);
        trash.set(canonical, original);
        return true;
      }),
    freePath: (folder, name, planned) =>
      Effect.map(plan(folder, name, planned), ({ path }) => path),
    write: (folder, name, bytes) =>
      Effect.map(plan(folder, name), ({ path }) => {
        files.set(path, bytes.slice());
        return path;
      }),
    restoreTarget: (path) => Effect.sync(() => restoreTarget(path)),
    hasOnlyVisiblePaths: (expected, kind) =>
      Effect.sync(() =>
        [...files.keys()]
          .filter((path) => kind !== "markdown" || /\.md$/i.test(path))
          .every(
            (path) => expected.has(path) || path.split("/").some((part) => part.startsWith(".")),
          ),
      ),
    restoreFile: (path, bytes) =>
      Effect.suspend(() => {
        if (restoreTarget(path) !== "missing") return Effect.fail(new NotePathTakenError());
        files.set(path, Uint8Array.from(bytes));
        return Effect.void;
      }),
    resourceUrl: (path) =>
      Effect.sync(() =>
        files.has(normalizePath(path)) ? `memory://${normalizePath(path)}` : undefined,
      ),
    open: (path) =>
      files.has(normalizePath(path))
        ? Effect.sync(() => {
            opened.push(normalizePath(path));
          })
        : Effect.fail(new NoteNotFoundError()),
  });
  return {
    layer,
    seed: (path: string, bytes: Uint8Array = new Uint8Array([1])) => {
      files.set(normalizePath(path), bytes);
    },
    remove: (path: string) => {
      files.delete(normalizePath(path));
    },
    bytes: (path: string) => files.get(normalizePath(path)),
    paths: () => [...files.keys()].toSorted(),
    opened: () => [...opened],
    trashed: () => [...trash.keys()].toSorted(),
    seedReference: (path: string, reference: OriginalBacklink) => {
      const canonical = normalizePath(path);
      backlinks.set(canonical, [...(backlinks.get(canonical) ?? []), reference]);
    },
  };
};

/**
 * In-memory `LocalFiles`: a picked file is movable when its handle is a string (its path outside
 * the vault); `removed` lists the paths removed, `failing` makes every removal fail.
 */
export const memoryLocalFiles = () => {
  const removed: string[] = [];
  let failing = false;
  const layer = Layer.succeed(LocalFiles)({
    movable: (file: PickedFile) => Effect.succeed(typeof file.handle === "string"),
    remove: (file: PickedFile) =>
      failing || typeof file.handle !== "string"
        ? Effect.fail(new LocalFileRemoveError({ cause: new Error("not removable") }))
        : Effect.sync(() => {
            removed.push(file.handle as string);
          }),
  });
  return {
    layer,
    removed: () => [...removed],
    setFailing: (next: boolean) => {
      failing = next;
    },
  };
};
