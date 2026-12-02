import { Effect } from "effect";
import { communityType, normalizeShortCode, selectableIds } from "../../domain/communities";
import { NoteStore, VaultFiles, recordFolder, type Frontmatter } from "../notes";
import { SettingsService } from "../shell";
import { SetupReviewChangedError } from "./errors";

type KnownCommunity = {
  readonly path: string;
  readonly id: string | undefined;
  readonly selectable: boolean;
  readonly name: string | undefined;
  readonly short_code: string | undefined;
  readonly color: string | undefined;
};

const text = (value: unknown) => (typeof value === "string" ? value.trim() : undefined);

const shortCode = (value: unknown) =>
  typeof value === "string" ? normalizeShortCode(value) : undefined;

const knownCommunity = (path: string, frontmatter: Frontmatter): KnownCommunity | undefined => {
  const decoded = communityType.decode({ path, frontmatter });
  if (decoded.kind === "not-this-type") return undefined;
  return {
    path,
    id: decoded.id,
    selectable: selectableIds([decoded]).length > 0,
    name: text(frontmatter["name"]),
    short_code: shortCode(frontmatter["short_code"]),
    color: text(frontmatter["color"]),
  };
};

export const readSetupVault = (mode: "proposal" | "review") =>
  Effect.gen(function* () {
    const vault = yield* VaultFiles;
    const notes = yield* NoteStore;
    const { rootFolder } = yield* SettingsService.use(({ current }) => current);
    const folder = yield* vault.folderPath(recordFolder(rootFolder, communityType));
    const listing = yield* vault.listPaths;
    // Test and harness adapters may keep Markdown apart from linked binary files.
    const indexed = yield* notes.list;
    const paths = [...new Set([...listing, ...indexed.map(({ path }) => path)])]
      .filter((path) => /\.md$/i.test(path))
      .toSorted();
    const found = yield* Effect.forEach(
      paths,
      (path) =>
        Effect.map(vault.read(path), (bytes) =>
          bytes === undefined ? undefined : knownCommunity(path, notes.backupFrontmatter(bytes)),
        ),
      { concurrency: 4 },
    );
    // The host can list a newly synced Markdown file on disk before it exposes a readable TFile.
    if (mode === "review" && !(yield* vault.hasOnlyVisiblePaths(new Set(paths), "markdown"))) {
      return yield* Effect.fail(new SetupReviewChangedError());
    }
    const communities = found.filter((candidate) => candidate !== undefined);
    return { folder, communities };
  });

export type SetupVault = Effect.Success<ReturnType<typeof readSetupVault>>;
