import { Effect } from "effect";
import { linkedPath, matterType, sourceType } from "../../domain/matters";
import type { EditableRecord } from "../../domain/notes";
import type { NoteSnapshot } from "../notes";
import { noteSnapshot, VaultFiles } from "../notes";
import { indexed, readLiveRecord } from "./live-records";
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
type OriginalClaim = { readonly foreign: boolean; readonly files: readonly BundleAttachment[] };

const loadSource = (source: { readonly id: string | undefined; readonly path: string }) =>
  source.id === undefined
    ? Effect.succeed(undefined)
    : readSource({ id: source.id, path: source.path });

const claimFrom = (source: CurrentSource, foreign: boolean) =>
  Effect.map(originalsOf(source), (links): OriginalClaim => ({ foreign, files: links.flat() }));

const scopedAttachments = (claims: readonly OriginalClaim[]): BundleAttachment[] => {
  const blocked = new Set(
    claims.filter((claim) => claim.foreign).flatMap((claim) => claim.files.map(({ path }) => path)),
  );
  const byPath = new Map<string, BundleAttachment>();
  for (const claim of claims.filter((each) => !each.foreign)) {
    for (const file of claim.files) if (!blocked.has(file.path)) byPath.set(file.path, file);
  }
  return [...byPath.values()];
};

export const availableAttachments = (
  communityId: string,
  matterIds: readonly string[],
  matters: MatterIndex,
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
          if (current === undefined) return [];
          const foreign = current.values.community_id !== communityId;
          const related =
            source.kind === "editable" && belongsTo(current.values, communityId, included, matters);
          if (!foreign && !related) return [];
          return [yield* claimFrom(current, foreign)];
        }),
      { concurrency: 8 },
    );
    return scopedAttachments(claims.flat());
  });
