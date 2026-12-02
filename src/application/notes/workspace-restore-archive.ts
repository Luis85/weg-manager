import { Effect, Schema } from "effect";
import { hasSafeRestoreLayout, isCalendarDate, isSafeRestorePath } from "../../domain/notes";
import { InvalidArchiveError } from "./errors";
import { sha256 } from "./sha256";
import { readStoredZip } from "./workspace-restore-store-zip";
import { MAX_CLASSIC_ZIP_SIZE } from "./zip-archive";

const manifestPath = "backup-manifest.json";
const payloadName = /^files\/(?!00000000)[0-9]{8}\.(?:md|bin)$/;
const markdown = /\.md$/i;
const decoder = new TextDecoder("utf-8", { fatal: true });

const ManifestFile = Schema.Struct({
  path: Schema.String,
  entry: Schema.String.check(Schema.makeFilter((value) => payloadName.test(value))),
  size: Schema.Number.check(
    Schema.makeFilter((value) => Number.isSafeInteger(value) && value >= 0),
  ),
  sha256: Schema.String.check(Schema.makeFilter((value) => /^[a-f0-9]{64}$/.test(value))),
});

const MissingReference = Schema.Struct({
  from: Schema.String,
  target: Schema.String.check(Schema.makeFilter((value) => value.trim() !== "")),
});

const Manifest = Schema.Struct({
  schema: Schema.Literal("weg-manager.backup/v1"),
  root_folder: Schema.String.check(Schema.makeFilter(isSafeRestorePath)),
  created_on: Schema.String.check(Schema.makeFilter(isCalendarDate)),
  files: Schema.Array(ManifestFile),
  missing_references: Schema.Array(MissingReference),
});
type Manifest = typeof Manifest.Type;

const invalid = (): never => {
  throw new Error("Invalid workspace backup archive.");
};

const allowedEntry = (name: string): boolean => name === manifestPath || payloadName.test(name);

const parseManifest = (bytes: Uint8Array | undefined): Manifest => {
  if (bytes === undefined) return invalid();
  const value: unknown = JSON.parse(decoder.decode(bytes));
  return Schema.decodeUnknownSync(Manifest)(value);
};

const checkReferences = (manifest: Manifest, paths: ReadonlySet<string>) => {
  const unique = new Set<string>();
  for (const { from, target } of manifest.missing_references) {
    const key = JSON.stringify([from, target]);
    if (unique.has(key) || !paths.has(from) || !markdown.test(from)) return invalid();
    unique.add(key);
  }
  return manifest.missing_references;
};

type RestoreFile = { readonly path: string; readonly bytes: Uint8Array; readonly sha256: string };
type RestoreArchive = {
  readonly root: string;
  readonly createdOn: string;
  readonly digest: string;
  readonly missing: Manifest["missing_references"];
  readonly files: readonly RestoreFile[];
};

const readPayload = (
  expected: Manifest["files"][number],
  entries: ReadonlyMap<string, Uint8Array>,
): RestoreFile => {
  const bytes = entries.get(expected.entry);
  if (bytes === undefined || bytes.length !== expected.size) return invalid();
  if (markdown.test(expected.path) !== expected.entry.endsWith(".md")) return invalid();
  return { path: expected.path, bytes, sha256: expected.sha256 };
};

const parseArchive = (bytes: Uint8Array) => {
  const entries = readStoredZip(bytes, allowedEntry);
  const manifest = parseManifest(entries.get(manifestPath));
  const paths = manifest.files.map(({ path }) => path);
  const names = new Set(manifest.files.map(({ entry }) => entry));
  if (names.size !== paths.length || entries.size !== names.size + 1) return invalid();
  if (!hasSafeRestoreLayout(paths)) return invalid();
  return {
    root: manifest.root_folder,
    createdOn: manifest.created_on,
    missing: checkReferences(manifest, new Set(paths)),
    files: manifest.files.map((file) => readPayload(file, entries)),
  };
};

/** Validates exact payloads and prepares an in-memory restore plan before any disk operation. */
export const readBackupArchive = (
  bytes: Uint8Array,
): Effect.Effect<RestoreArchive, InvalidArchiveError> =>
  Effect.gen(function* () {
    const { snapshot, parsed } = yield* Effect.try({
      try: () => {
        if (bytes.length >= MAX_CLASSIC_ZIP_SIZE) return invalid();
        const contents = Uint8Array.from(bytes);
        return { snapshot: contents, parsed: parseArchive(contents) };
      },
      catch: () => new InvalidArchiveError(),
    });

    for (const file of parsed.files) {
      if ((yield* sha256(file.bytes)) !== file.sha256)
        return yield* Effect.fail(new InvalidArchiveError());
    }
    return { ...parsed, digest: yield* sha256(snapshot) };
  });
