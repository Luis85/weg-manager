import { Effect } from "effect";
import { linkedPath, parseRetentionHistory, sourceType } from "../../domain/matters";
import { parseRecordId, parseSchemaMarker, type Frontmatter } from "../../domain/notes";
import { NoteStore, VaultFiles, readCurrentNote, type Note, type OriginalBacklink } from "../notes";
import { RETENTION_HISTORY, type RemovalReference } from "./private-content-decision";
import { originalClassificationReferences, type OriginalScope } from "./private-original-history";
import { CLASSIFICATION_HISTORY } from "./source-classification-proof";

const ATTACHMENT_TYPES = new Set(["message-bundle", "owner-information", "dispatch", "output"]);
const COPY_SCHEMAS = new Set(["weg-manager.dispatch/v1", "weg-manager.output/v1"]);
const FILES = "files";
const ATTACHMENTS = "attachment_paths";
const REMOVED_COUNT = "removed_attachment_count";

export type OriginalEdit = {
  readonly path: string;
  readonly source: boolean;
  readonly before: Frontmatter;
  readonly set: Frontmatter;
};

type Claim = { readonly reference: RemovalReference; readonly edit?: OriginalEdit };
const strings = (value: unknown): string[] => {
  if (typeof value === "string") return [value];
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
};

const isTextList = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.every((entry: unknown) => typeof entry === "string");

const matching = (scope: OriginalScope, notePath: string, entries: readonly string[]) =>
  VaultFiles.use((files) =>
    Effect.forEach(entries, (entry) => {
      const path = linkedPath(entry).split("#", 1)[0] ?? "";
      if (path === "") return Effect.succeed(false);
      return path === scope.path
        ? Effect.succeed(true)
        : Effect.map(files.resolve(path, notePath), (actual) => actual === scope.path);
    }),
  );

const filteredEntries = (scope: OriginalScope, notePath: string, entries: readonly string[]) =>
  Effect.map(matching(scope, notePath, entries), (matches) =>
    entries.filter((_entry, index) => !matches[index]),
  );

const savedField = (frontmatter: Frontmatter) => {
  const schema = parseSchemaMarker(frontmatter["schema"]);
  if (schema.kind !== "record" || schema.version !== 1) return undefined;
  if (parseRecordId(frontmatter["id"])?.type !== schema.type) return undefined;
  if (schema.type === sourceType.type) return FILES;
  return ATTACHMENT_TYPES.has(schema.type) ? ATTACHMENTS : undefined;
};

const slim = (frontmatter: Frontmatter, keys: readonly string[]): Frontmatter =>
  Object.fromEntries(keys.map((key) => [key, frontmatter[key]]));

export const currentClaimFields = (frontmatter: Frontmatter) =>
  slim(frontmatter, [
    "schema",
    "id",
    "community_id",
    FILES,
    ATTACHMENTS,
    CLASSIFICATION_HISTORY,
    RETENTION_HISTORY,
    REMOVED_COUNT,
  ]);

const isForeign = (scope: OriginalScope, frontmatter: Frontmatter) =>
  typeof frontmatter["community_id"] === "string" &&
  frontmatter["community_id"] !== scope.communityId;

const unsupported = (path: string): Claim => ({ reference: { path, kind: "unsupported" } });

const referencesToTarget = (scope: OriginalScope, note: Note) =>
  Effect.gen(function* () {
    const files = strings(note.frontmatter[FILES]);
    const attachments = strings(note.frontmatter[ATTACHMENTS]);
    const fileMatches = yield* filteredEntries(scope, note.path, files);
    const attachmentMatches = yield* filteredEntries(scope, note.path, attachments);
    const history = yield* originalClassificationReferences(scope, note);
    return {
      fileMatches,
      attachmentMatches,
      inFiles: files.length !== fileMatches.length,
      inAttachments: attachments.length !== attachmentMatches.length,
      attachmentCount: attachments.length,
      history,
    };
  });

type Declaration = Effect.Success<ReturnType<typeof referencesToTarget>>;

const sourceClaim = (note: Note, declaration: Declaration): Claim => {
  const { fileMatches, inFiles, history } = declaration;
  if (
    !history.repairable ||
    parseRetentionHistory(note.frontmatter[RETENTION_HISTORY]) === undefined
  )
    return unsupported(note.path);
  return {
    reference: { path: note.path, kind: "reference" },
    edit: {
      path: note.path,
      source: true,
      before: currentClaimFields(note.frontmatter),
      set: {
        ...(inFiles ? { [FILES]: fileMatches } : {}),
        ...(history.affected ? { [CLASSIFICATION_HISTORY]: history.retained } : {}),
      },
    },
  };
};

const countOf = (value: unknown): number | undefined => {
  if (value === undefined) return 0;
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
};

const attachmentClaim = (note: Note, previous: number, remaining: readonly string[]): Claim => {
  const oldCount = countOf(note.frontmatter[REMOVED_COUNT]);
  if (oldCount === undefined) return unsupported(note.path);
  const count = oldCount + previous - remaining.length;
  if (!Number.isSafeInteger(count)) return unsupported(note.path);
  return {
    reference: {
      path: note.path,
      kind: COPY_SCHEMAS.has(String(note.frontmatter["schema"])) ? "copy" : "reference",
    },
    edit: {
      path: note.path,
      source: false,
      before: currentClaimFields(note.frontmatter),
      set: { [ATTACHMENTS]: remaining, [REMOVED_COUNT]: count },
    },
  };
};

const unsupportedAt = (note: Note, scope: OriginalScope) =>
  unsupported(isForeign(scope, note.frontmatter) ? "" : note.path);

const managedClaim = (
  note: Note,
  field: typeof FILES | typeof ATTACHMENTS,
  declaration: Declaration,
) => {
  const { inFiles, inAttachments, attachmentMatches, attachmentCount, history } = declaration;
  if (field === FILES && !inAttachments && (inFiles || history.affected))
    return sourceClaim(note, declaration);
  if (field === ATTACHMENTS && inAttachments && !inFiles && !history.affected)
    return attachmentClaim(note, attachmentCount, attachmentMatches);
  return unsupported(note.path);
};

const referencesMatch = ({ inFiles, inAttachments, history }: Declaration) =>
  inFiles || inAttachments || history.affected;

const canRepair = (
  field: typeof FILES | typeof ATTACHMENTS,
  note: Note,
  backlinks: readonly OriginalBacklink[],
  declaration: Declaration,
) => {
  const includesField = field === FILES ? declaration.inFiles : declaration.inAttachments;
  if (includesField && !isTextList(note.frontmatter[field])) return false;
  return backlinks.every(
    ({ property }) =>
      property === field ||
      (field === FILES && property === CLASSIFICATION_HISTORY && declaration.history.affected),
  );
};

const claimFrom = (scope: OriginalScope, note: Note, backlinks: readonly OriginalBacklink[]) =>
  Effect.gen(function* () {
    const declaration = yield* referencesToTarget(scope, note);
    if (!referencesMatch(declaration) && backlinks.length === 0) return undefined;
    const field = savedField(note.frontmatter);
    if (field === undefined || note.frontmatter["community_id"] !== scope.communityId)
      return unsupportedAt(note, scope);
    if (!canRepair(field, note, backlinks, declaration)) return unsupported(note.path);
    return managedClaim(note, field, declaration);
  });

const candidateNotes = (scope: OriginalScope, rows: readonly Note[]) =>
  Effect.forEach(rows, (note) =>
    Effect.map(referencesToTarget(scope, note), (declaration) =>
      referencesMatch(declaration) ? [note.path] : [],
    ),
  );

/** Both native Markdown backlinks and plugin attachment fields can veto a removal. */
export const originalClaims = (scope: OriginalScope, sourcePath: string) =>
  Effect.gen(function* () {
    const store = yield* NoteStore;
    const vaultFiles = yield* VaultFiles;
    const cached = yield* store.list;
    const backlinks = yield* vaultFiles.originalBacklinks(scope.path);
    const candidates = (yield* candidateNotes(scope, cached)).flat();
    const paths = [
      ...new Set([sourcePath, ...candidates, ...backlinks.map(({ notePath }) => notePath)]),
    ].toSorted();
    const cachedByPath = new Map(cached.map((note) => [note.path, note]));
    const claims = yield* Effect.forEach(paths, (path) =>
      Effect.matchEffect(readCurrentNote(path), {
        onFailure: () =>
          Effect.succeed(unsupportedAt(cachedByPath.get(path) ?? { path, frontmatter: {} }, scope)),
        onSuccess: (note) =>
          claimFrom(
            scope,
            note,
            backlinks.filter(({ notePath }) => notePath === path),
          ),
      }),
    );
    return claims.filter((claim) => claim !== undefined);
  });
