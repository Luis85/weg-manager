import { Effect } from "effect";
import { clashKey } from "../../domain/notes";
import { SettingsService } from "../shell";
import { WorkspaceBackupChangedError } from "./errors";
import { isInFolder } from "./folders";
import { NoteStore, VaultFiles, type Note } from "./ports";
import { sha256 } from "./sha256";

type Reference = { readonly from: string; readonly target: string };

export type WorkspaceBackupPreview = {
  readonly root: string;
  readonly files: readonly string[];
  readonly missing: readonly Reference[];
};

const generatedArchiveFolders = ["Sicherungen", "Ausgabepakete"];

const folderBelow = (root: string, name: string) => (root === "/" ? name : `${root}/${name}`);

const eligible = (path: string, root: string): boolean => {
  if (path.split("/").some((part) => part.startsWith("."))) return false;
  const key = clashKey(path);
  return (
    !key.endsWith(".zip") ||
    !isInFolder(path, root) ||
    !generatedArchiveFolders.some((folder) => isInFolder(key, clashKey(folderBelow(root, folder))))
  );
};

const textList = (raw: unknown): readonly string[] =>
  Array.isArray(raw)
    ? raw.filter((value: unknown): value is string => typeof value === "string")
    : [];

const linkTarget = (value: string): string => {
  const text = value.trim();
  if (!text.startsWith("[[") || !text.endsWith("]]")) return text;
  return (text.slice(2, -2).split(/[|#]/, 1)[0] ?? "").trim();
};

const noteTargets = (from: string, values: readonly string[], link: boolean) =>
  [...new Set(values.filter(Boolean))].toSorted().map((target) => ({ from, target, link }));

const referencesOf = ({ path, frontmatter }: Note) => [
  ...noteTargets(path, textList(frontmatter["files"]).map(linkTarget), true),
  ...noteTargets(
    path,
    textList(frontmatter["attachment_paths"]).map((entry) => entry.trim()),
    false,
  ),
];

const readManagedNote = (path: string) =>
  Effect.gen(function* () {
    const bytes = yield* VaultFiles.use((vault) => vault.read(path));
    if (bytes === undefined) return yield* Effect.fail(new WorkspaceBackupChangedError());
    const store = yield* NoteStore;
    const frontmatter = store.backupFrontmatter(bytes);
    const schema = frontmatter["schema"];
    if (typeof schema !== "string" || !schema.startsWith("weg-manager.")) return [];
    return [{ path, frontmatter, digest: yield* sha256(bytes) }];
  });

/** The live properties used to select originals and the hashes of the bytes that supplied them. */
export const readWorkspaceBackupScope = Effect.gen(function* () {
  const vault = yield* VaultFiles;
  const { rootFolder } = yield* SettingsService.use(({ current }) => current);
  const root = yield* vault.folderPath(rootFolder);
  const paths = (yield* vault.listPaths).filter((path) => eligible(path, root)).toSorted();
  const visible = new Set(paths);
  const notes = yield* Effect.forEach(
    paths.filter((path) => /\.md$/i.test(path)),
    readManagedNote,
    {
      concurrency: 4,
    },
  );
  const managed = notes.flat();
  const files = new Set(paths.filter((path) => isInFolder(path, root)));
  const missing = new Map<string, Reference>();

  for (const note of managed) files.add(note.path);

  const references = managed.flatMap(referencesOf);
  for (const reference of references) {
    const { from, target, link } = reference;
    const canonical = link ? ((yield* vault.resolve(target, from)) ?? target) : target;
    if (visible.has(canonical)) files.add(canonical);
    else missing.set(JSON.stringify([from, target]), { from, target });
  }

  return {
    preview: {
      root,
      files: [...files].toSorted(),
      missing: [...missing.values()],
    } satisfies WorkspaceBackupPreview,
    managed: managed.map(({ path, digest }) => ({ path, digest })),
  };
});

export const readWorkspaceBackup = Effect.map(readWorkspaceBackupScope, ({ preview }) => preview);

export const workspaceBackupFolder = (root: string): string => folderBelow(root, "Sicherungen");
