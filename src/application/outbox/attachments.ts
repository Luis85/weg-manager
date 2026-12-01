import { Effect } from "effect";
import { linkedPath, matterType, sourceType } from "../../domain/matters";
import type { EditableRecord, Frontmatter } from "../../domain/notes";
import { originalClaimUnchanged, originalDisclosureProof } from "../matters";
import type { NoteSnapshot } from "../notes";
import { noteSnapshot, readCurrentNote, VaultFiles } from "../notes";
import { indexed, readLiveRecord, requireLive } from "./live-records";
import type { BundleAttachment } from "./types";

type MatterIndex = NoteSnapshot<typeof matterType.fields>;
type Source = typeof sourceType.fields;

const belongsTo = (
  values: { readonly community_id?: string; readonly matter_ids?: readonly string[] },
  communityId: string,
  included: ReadonlySet<string>,
  matters: MatterIndex,
): boolean => {
  if (values.community_id !== communityId) return false;
  const ids = values.matter_ids ?? [];
  return (
    ids.some((id) => included.has(id)) &&
    ids.every((id) => indexed(matters, id)?.values.community_id === communityId)
  );
};

const noSource = () => Effect.succeed(undefined);

const originalsOf = (source: {
  readonly id: string;
  readonly path: string;
  readonly values: { readonly files?: readonly string[] };
}) =>
  VaultFiles.use((files) =>
    Effect.forEach(source.values.files ?? [], (entry) =>
      Effect.gen(function* () {
        const linked = linkedPath(entry);
        const path = yield* files.resolve(linked, source.path);
        if (path === undefined || /\.md$/i.test(path)) return [];
        if (!(yield* files.exists(path))) return [];
        return [{ path, name: path.slice(path.lastIndexOf("/") + 1), sourceId: source.id }];
      }),
    ),
  );

const readSource = (source: { readonly id: string; readonly path: string }) =>
  readLiveRecord<Source>(sourceType, source).pipe(
    Effect.catchTags({
      InvalidMessageBundleError: noSource,
      NoteNotFoundError: noSource,
      NoteUnreadableError: noSource,
    }),
  );

type CurrentSource = EditableRecord<Source>;
type OriginalClaim = {
  readonly source?: CurrentSource;
  readonly foreign: boolean;
  readonly related: boolean;
  readonly editable: boolean;
  readonly files: readonly BundleAttachment[];
};

const loadSource = (source: { readonly id: string | undefined; readonly path: string }) =>
  source.id === undefined
    ? Effect.succeed(undefined)
    : readSource({ id: source.id, path: source.path });

const claimFrom = (source: CurrentSource, flags: Omit<OriginalClaim, "source" | "files">) =>
  Effect.map(originalsOf(source), (links): OriginalClaim => ({
    source,
    ...flags,
    files: links.flat(),
  }));

type IndexedSource = NoteSnapshot<Source>["notes"][number];

const listedFiles = (frontmatter: Frontmatter): readonly string[] => {
  const raw = frontmatter["files"];
  if (typeof raw === "string") return [raw];
  return Array.isArray(raw)
    ? raw.filter((entry): entry is string => typeof entry === "string")
    : [];
};

/** Read-only or damaged claims can veto a handoff, even though they cannot authorize one. */
const unreadableClaim = (row: IndexedSource, communityId: string) =>
  Effect.gen(function* () {
    const raw = yield* readCurrentNote(row.path).pipe(
      Effect.map(({ frontmatter }) => frontmatter),
      Effect.catch(() => Effect.succeed(row.frontmatter)),
    );
    const community = raw["community_id"];
    const links = listedFiles(raw);
    const files = yield* originalsOf({
      id: row.id ?? "",
      path: row.path,
      values: { files: links.length > 0 ? links : listedFiles(row.frontmatter) },
    });
    return {
      foreign: typeof community === "string" && community !== communityId,
      related: false,
      editable: false,
      files: files.flat(),
    } satisfies OriginalClaim;
  });

const scopedAttachments = (claims: readonly OriginalClaim[]): BundleAttachment[] => {
  const blocked = new Set(
    claims.filter((claim) => claim.foreign).flatMap((claim) => claim.files.map(({ path }) => path)),
  );
  const byPath = new Map<string, BundleAttachment>();
  for (const claim of claims.filter((each) => each.related)) {
    for (const file of claim.files) if (!blocked.has(file.path)) byPath.set(file.path, file);
  }
  return [...byPath.values()];
};

const attachmentClaims = (
  communityId: string,
  matterIds: readonly string[],
  matters: MatterIndex,
  includeUnrelated: boolean,
) =>
  Effect.gen(function* () {
    const sourceIndex = yield* noteSnapshot(sourceType);
    if (sourceIndex.failure !== undefined) return yield* Effect.fail(sourceIndex.failure);
    const included = new Set(matterIds);
    const claims = yield* Effect.forEach(
      sourceIndex.notes,
      (source) =>
        Effect.gen(function* () {
          const current = yield* loadSource(source);
          if (current === undefined) {
            return includeUnrelated ? [yield* unreadableClaim(source, communityId)] : [];
          }
          if (includeUnrelated && current.issues.some(({ key }) => key === "files")) {
            return [yield* unreadableClaim(source, communityId)];
          }
          const foreign = current.values.community_id !== communityId;
          const editable = source.kind === "editable";
          const related = editable && belongsTo(current.values, communityId, included, matters);
          if (!includeUnrelated && !foreign && !related) return [];
          return [yield* claimFrom(current, { foreign, related, editable })];
        }),
      { concurrency: 8 },
    );
    return claims.flat();
  });

export const availableAttachments = (
  communityId: string,
  matterIds: readonly string[],
  matters: MatterIndex,
) => Effect.map(attachmentClaims(communityId, matterIds, matters, false), scopedAttachments);

const byOriginal = (claims: readonly OriginalClaim[]) => {
  const byPath = new Map<string, OriginalClaim[]>();
  for (const claim of claims) {
    for (const { path } of claim.files) {
      const previous = byPath.get(path) ?? [];
      previous.push(claim);
      byPath.set(path, previous);
    }
  }
  return byPath;
};

const restrictions = ["private", "internal", "stale", "unreviewed"] as const;

const disclosureOf = (file: BundleAttachment, claims: readonly OriginalClaim[]) =>
  Effect.gen(function* () {
    const states = yield* Effect.forEach(claims, (claim) =>
      claim.editable && claim.source !== undefined
        ? originalDisclosureProof(claim.source, file.path)
        : Effect.succeed("unreviewed" as const),
    );
    const disclosure = restrictions.find((reason) => states.includes(reason));
    if (disclosure !== undefined) return { ...file, disclosure };
    const digests = new Set(
      states.flatMap((state) => (typeof state === "string" ? [] : [state.digest])),
    );
    const [proof] = digests;
    return digests.size === 1 && proof !== undefined
      ? { ...file, proof }
      : { ...file, disclosure: "stale" as const };
  });

const currentMatterIds = (
  sources: readonly CurrentSource[],
  matters: MatterIndex,
  communityId: string,
) =>
  Effect.gen(function* () {
    const ids = new Set(sources.flatMap(({ values }) => values.matter_ids ?? []));
    const current = yield* Effect.forEach(
      ids,
      (id) =>
        requireLive(matterType, matters, id).pipe(
          Effect.map(({ values }) => (values.community_id === communityId ? [id] : [])),
          Effect.catch(() => Effect.succeed([])),
        ),
      { concurrency: 8 },
    );
    return new Set(current.flat());
  });

const staleOriginals = (
  evaluated: readonly BundleAttachment[],
  byPath: ReadonlyMap<string, readonly OriginalClaim[]>,
  matters: MatterIndex,
  communityId: string,
) =>
  Effect.gen(function* () {
    const allowed = evaluated.filter(({ disclosure }) => disclosure === undefined);
    const claims = new Set(allowed.flatMap(({ path }) => byPath.get(path) ?? []));
    const sources = [...claims].flatMap(({ source }) => (source === undefined ? [] : [source]));
    const liveIds = yield* currentMatterIds(sources, matters, communityId);
    // Check all candidate claims after the original reads, including claims hashed earlier.
    const stale = yield* Effect.forEach(claims, ({ source, files }) =>
      Effect.gen(function* () {
        if (
          source === undefined ||
          !(source.values.matter_ids ?? []).every((id) => liveIds.has(id))
        ) {
          return files;
        }
        return (yield* originalClaimUnchanged(source)) ? [] : files;
      }),
    );
    return new Set(stale.flat().map(({ path }) => path));
  });

/** Every live claim on the same original can veto its inclusion in an external list. */
export const attachmentDisclosure = (
  communityId: string,
  matterIds: readonly string[],
  matters: MatterIndex,
) =>
  Effect.gen(function* () {
    const claims = yield* attachmentClaims(communityId, matterIds, matters, true);
    const originals = scopedAttachments(claims);
    const byPath = byOriginal(claims);
    const evaluated = yield* Effect.forEach(
      originals,
      (file) => disclosureOf(file, byPath.get(file.path) ?? []),
      {
        concurrency: 4,
      },
    );
    const stale = yield* staleOriginals(evaluated, byPath, matters, communityId);
    return evaluated.map((file) =>
      file.disclosure === undefined && stale.has(file.path)
        ? { ...file, disclosure: "stale" as const }
        : file,
    );
  });
