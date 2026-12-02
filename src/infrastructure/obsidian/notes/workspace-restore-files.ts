import { Effect, Result } from "effect";
import { normalizePath, type Vault } from "obsidian";
import {
  NotePathTakenError,
  type RestoreTarget,
  type VaultFiles,
} from "../../../application/notes";
import { writeCommand } from "../../../application/notes/adapter";
import { VaultReadError } from "../../../application/shell";
import {
  clashKey,
  hasRestoreAlias,
  isSafeRestorePath,
  restorePathPrefixes,
} from "../../../domain/notes";
import { restoreDisk } from "./restore-disk";
import { vaultTree } from "./vault-tree";

type Inspection = { readonly status: RestoreTarget; readonly folders: readonly string[] };
type Segment = RestoreTarget | "folder";

const blocked: Inspection = { status: "blocked", folders: [] };

const configKey = (vault: Vault) => clashKey(normalizePath(vault.configDir));

const inConfig = (config: string, path: string) => {
  const key = clashKey(path);
  return key === config || key.startsWith(`${config}/`);
};

const writablePath = (vault: Vault, path: string): boolean =>
  isSafeRestorePath(path) && normalizePath(path) === path && !inConfig(configKey(vault), path);

const visiblePath = (config: string, path: string): boolean =>
  !inConfig(config, path) && !path.split("/").some((part) => part.startsWith("."));

const directoryList = (vault: Vault, folder: string) =>
  vault.adapter.list(folder === "/" ? "" : folder);

const skipLinkedFolder = (kind: "markdown" | undefined, folder: string, disk: Segment) =>
  kind === "markdown" && folder !== "/" && disk === "blocked";

const hasOnlyPaths = (vault: Vault, expected: ReadonlySet<string>, kind?: "markdown") => {
  const pending = ["/"];
  const config = configKey(vault);
  const disk = restoreDisk(vault.adapter);
  const visible = (path: string) => visiblePath(config, path);
  const unexpected = (path: string) =>
    visible(path) && (kind !== "markdown" || /\.md$/i.test(path)) && !expected.has(path);
  const visit = async (): Promise<boolean> => {
    const folder = pending.pop();
    if (folder === undefined) return true;
    const type = disk.checkRoot ? await disk.stat(folder) : "folder";
    if (type !== "folder") return skipLinkedFolder(kind, folder, type) ? visit() : false;
    const { files, folders } = await directoryList(vault, folder);
    if (files.some(unexpected)) return false;
    for (const child of folders) if (visible(child)) pending.push(child);
    return visit();
  };
  return visit();
};

const loadedKind = (vault: Vault, path: string, disk: Segment): Segment => {
  if (disk === "folder" && vault.getFolderByPath(path) !== null) return "folder";
  if (disk === "file" && vault.getFileByPath(path) !== null) return "file";
  return "blocked";
};

const checkSegment = (vault: Vault, disk: ReturnType<typeof restoreDisk>) => {
  const { siblingsOf } = vaultTree(vault);
  return async (parent: string, target: string): Promise<Segment> => {
    const entries = siblingsOf(parent);
    if (hasRestoreAlias(entries, target)) return "blocked";
    const [names, actual] = await Promise.all([directoryList(vault, parent), disk.stat(target)]);
    const siblings = [...names.files, ...names.folders];
    if (hasRestoreAlias(siblings, target)) return "blocked";
    if (actual === "missing")
      return entries.includes(target) || siblings.includes(target) ? "blocked" : "missing";
    return siblings.includes(target) ? loadedKind(vault, target, actual) : "blocked";
  };
};

const walk = async (
  getSegment: ReturnType<typeof checkSegment>,
  prefixes: readonly string[],
  parent: string,
): Promise<Inspection> => {
  const [target, ...remaining] = prefixes;
  if (target === undefined) return blocked;
  const type = await getSegment(parent, target);
  if (type === "missing") return { status: "missing", folders: prefixes.slice(0, -1) };
  if (remaining.length === 0) return type === "file" ? { status: "file", folders: [] } : blocked;
  return type === "folder" ? walk(getSegment, remaining, target) : blocked;
};

const inspectPath =
  (vault: Vault) =>
  async (path: string): Promise<Inspection> => {
    if (!writablePath(vault, path)) return blocked;
    const disk = restoreDisk(vault.adapter);
    if (disk.checkRoot && (await disk.stat("/")) !== "folder") return blocked;
    return walk(checkSegment(vault, disk), restorePathPrefixes(path), "/");
  };

const taken = () => Result.fail(new NotePathTakenError());

const createAt = async (
  vault: Vault,
  inspect: ReturnType<typeof inspectPath>,
  path: string,
  bytes: Uint8Array,
): Promise<Result.Result<void, NotePathTakenError>> => {
  const destination = await inspect(path);
  if (destination.status !== "missing") return taken();
  const next = destination.folders[0];
  if (next !== undefined) {
    await vault.createFolder(next);
    return createAt(vault, inspect, path, bytes);
  }
  await vault.createBinary(path, Uint8Array.from(bytes).buffer);
  return Result.succeed(undefined);
};

export const workspaceRestoreFiles = (
  vault: Vault,
): Pick<VaultFiles["Service"], "restoreTarget" | "restoreFile" | "hasOnlyVisiblePaths"> => {
  const inspect = inspectPath(vault);
  return {
    restoreTarget: (path) =>
      Effect.tryPromise({
        try: async () => (await inspect(path)).status,
        catch: (cause) => new VaultReadError({ cause }),
      }),
    hasOnlyVisiblePaths: (paths, kind) =>
      Effect.tryPromise({
        try: () => hasOnlyPaths(vault, paths, kind),
        catch: (cause) => new VaultReadError({ cause }),
      }),
    restoreFile: (path, bytes) =>
      writeCommand(async () => {
        try {
          return await createAt(vault, inspect, path, bytes);
        } catch (cause) {
          const latest = await inspect(path).catch(() => undefined);
          if (latest !== undefined && latest.status !== "missing") return taken();
          throw cause;
        }
      }),
  };
};
