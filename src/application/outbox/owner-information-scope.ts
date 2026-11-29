import { Effect } from "effect";
import { communityType } from "../../domain/communities";
import { matterType } from "../../domain/matters";
import type { NoteFields, NoteType } from "../../domain/notes";
import type { OwnerInformationInput } from "../../domain/outbox";
import { noteSnapshot, VaultFiles, type NoteSnapshot } from "../notes";
import { availableAttachments } from "./attachments";
import { requireLive } from "./live-records";
import { invalidOwnerInformation } from "./owner-information-records";

const inOwnerScope = <F extends NoteFields>(
  type: NoteType<F>,
  snapshot: NoteSnapshot<F>,
  id: string,
) =>
  requireLive(type, snapshot, id).pipe(
    Effect.catchTag("InvalidMessageBundleError", () =>
      Effect.fail(invalidOwnerInformation("scope")),
    ),
  );

const checkedMatters = (communityId: string, matterIds: readonly string[]) =>
  Effect.gen(function* () {
    yield* inOwnerScope(communityType, yield* noteSnapshot(communityType), communityId);
    const matters = yield* noteSnapshot(matterType);
    yield* Effect.forEach(
      matterIds,
      (id) =>
        Effect.flatMap(inOwnerScope(matterType, matters, id), (note) =>
          note.values.community_id === communityId
            ? Effect.void
            : Effect.fail(invalidOwnerInformation("scope")),
        ),
      { discard: true },
    );
    return matters;
  });

export const ownerInformationAttachments = (communityId: string, matterIds: readonly string[]) =>
  Effect.gen(function* () {
    if (communityId === "" || matterIds.length === 0) return [];
    const matters = yield* checkedMatters(communityId, matterIds);
    return yield* availableAttachments(communityId, matterIds, matters);
  });

export const checkOwnerInformationScope = ({
  community_id,
  matter_ids,
  attachment_paths,
}: OwnerInformationInput) =>
  Effect.gen(function* () {
    const matters = yield* checkedMatters(community_id, matter_ids);
    if (attachment_paths.length === 0) return;
    const available = yield* availableAttachments(community_id, matter_ids, matters);
    const paths = new Set(available.map((each) => each.path));
    if (!attachment_paths.every((path) => paths.has(path))) {
      return yield* Effect.fail(invalidOwnerInformation("attachment"));
    }
  });

const toHex = (hash: ArrayBuffer): string =>
  Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");

export const sha256 = (bytes: Uint8Array) =>
  Effect.map(
    Effect.promise(() => crypto.subtle.digest("SHA-256", Uint8Array.from(bytes))),
    toHex,
  );

/** Read only explicitly linked, scoped originals. The file digests are not exported or copied. */
export const ownerAttachmentDigests = (content: OwnerInformationInput) =>
  Effect.gen(function* () {
    yield* checkOwnerInformationScope(content);
    const files = yield* VaultFiles;
    return yield* Effect.forEach(content.attachment_paths.toSorted(), (path) =>
      Effect.gen(function* () {
        const bytes = yield* files.read(path);
        if (bytes === undefined) return yield* Effect.fail(invalidOwnerInformation("attachment"));
        return [path, yield* sha256(bytes)] as const;
      }),
    );
  });
