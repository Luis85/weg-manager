import { Context, Effect, Equal, Layer, Result, Semaphore } from "effect";
import { parseRecordId, type RecordValues } from "../../domain/notes";
import { messageBundleAttachmentText, messageBundleType } from "../../domain/outbox";
import { withOriginalRetentionPermit } from "../matters";
import { defineRecords, noteSnapshot, NoteStore, type Note, type RecordRow } from "../notes";
import { Clipboard } from "../shell";
import { withDecisionCardPermit } from "../week";
import { invalidBundle, readLiveRecord } from "./live-records";
import { bundlePreviewContent } from "./preview";
import { appendOutboxSnapshot } from "./snapshot-write";
import type { BundleAttachment, MessageBundlePreview } from "./types";

type BundleFields = typeof messageBundleType.fields;
type BundleValues = RecordValues<BundleFields>;
export type MessageBundle = RecordRow<BundleFields>;

const bundles = defineRecords({
  type: messageBundleType,
  title: "title",
  fallbackName: (values) => values.community_id,
  log: "message-bundles",
});

export const messageBundleList = bundles.list;
export const messageBundleListChanges = bundles.changes;

class BundleWrites extends Context.Service<
  BundleWrites,
  { readonly lock: Semaphore.Semaphore; readonly pending: Map<string, Note> }
>()("weg-manager/application/BundleWrites") {}

export const bundleWritesLayer = Layer.effect(
  BundleWrites,
  Effect.map(Semaphore.make(1), (lock) => ({ lock, pending: new Map() })),
);

type PreviewContent = Omit<MessageBundlePreview, "id">;

const approvedValues = (content: PreviewContent, paths: readonly string[]) =>
  messageBundleType.parse({
    title: content.input.occasion,
    community_id: content.input.communityId,
    recipient_id: content.input.recipientId,
    draft_ids: content.input.draftIds,
    matter_ids: [...new Set(content.items.flatMap((item) => item.matterIds))],
    language: content.language,
    ...content.profile,
    attachment_paths: paths.length === 0 ? undefined : paths,
  });

const canSelect = (content: PreviewContent, paths: readonly string[]): boolean =>
  new Set(paths).size === paths.length &&
  paths.every((path) => content.attachments.some((attachment) => attachment.path === path));

const unchanged = (approved: PreviewContent, live: PreviewContent): boolean =>
  approved.text === live.text &&
  approved.language === live.language &&
  Equal.equals(approved.profile, live.profile) &&
  Equal.equals(approved.items, live.items);

const sameSelectedAttachments = (
  approved: PreviewContent,
  live: PreviewContent,
  paths: readonly string[],
): boolean =>
  paths.every((path) => {
    const original = approved.attachments.find((item) => item.path === path);
    return live.attachments.some(
      (item) => item.path === path && item.sourceId === original?.sourceId,
    );
  });

const existingBundle = (
  id: string,
  expected: BundleValues,
  body: string,
  pending: Map<string, Note>,
) =>
  Effect.gen(function* () {
    const store = yield* NoteStore;
    const known = (yield* store.list).filter((note) => note.frontmatter["id"] === id);
    if (known.length > 1) return yield* Effect.fail(invalidBundle("stale"));
    const indexed = known[0];
    const note = indexed ?? pending.get(id);
    if (note === undefined) return undefined;
    const actual = yield* readLiveRecord(messageBundleType, { path: note.path, id });
    if (
      !Equal.equals(
        actual.values,
        Object.fromEntries(Object.entries(expected).filter(([, value]) => value !== undefined)),
      )
    ) {
      return yield* Effect.fail(invalidBundle("stale"));
    }
    if ((yield* store.readBody(actual.path)) !== body) {
      return yield* Effect.fail(invalidBundle("stale"));
    }
    if (indexed !== undefined) pending.delete(id);
    return { path: actual.path, frontmatter: actual.frontmatter };
  });

/** Saves the reviewed snapshot, while verifying every selected source against current vault data. */
export const createMessageBundle = (preview: MessageBundlePreview, paths: readonly string[]) =>
  BundleWrites.use(({ lock, pending }) =>
    lock.withPermit(
      withDecisionCardPermit(
        Effect.gen(function* () {
          if (parseRecordId(preview.id)?.type !== messageBundleType.type) {
            return yield* Effect.fail(invalidBundle("selection"));
          }
          if (!canSelect(preview, paths)) return yield* Effect.fail(invalidBundle("attachment"));
          const values = approvedValues(preview, paths);
          if (Result.isFailure(values)) return yield* Effect.fail(invalidBundle("scope"));
          const already = yield* existingBundle(preview.id, values.success, preview.text, pending);
          if (already !== undefined) return already;

          const live = yield* bundlePreviewContent(preview.input);
          if (!unchanged(preview, live)) return yield* Effect.fail(invalidBundle("stale"));
          if (!sameSelectedAttachments(preview, live, paths)) {
            return yield* Effect.fail(invalidBundle("attachment"));
          }
          return yield* appendOutboxSnapshot({
            type: messageBundleType,
            id: preview.id,
            title: values.success.title,
            values: values.success,
            body: live.text,
            pending,
          });
        }),
      ),
    ),
  ).pipe(withOriginalRetentionPermit);

const findSavedBundle = (bundle: MessageBundle) =>
  Effect.gen(function* () {
    if (bundle.id === undefined || !bundle.editable) {
      return yield* Effect.fail(invalidBundle("scope"));
    }
    const index = yield* noteSnapshot(messageBundleType);
    if (index.failure !== undefined) return yield* Effect.fail(index.failure);
    const current = index.byId.get(bundle.id);
    if (current?.kind === "read-only") return yield* Effect.fail(invalidBundle("scope"));
    return yield* readLiveRecord(messageBundleType, {
      id: bundle.id,
      path: current?.path ?? bundle.path,
    });
  });

const sameScope = (live: MessageBundle["values"], shown: MessageBundle["values"]): boolean =>
  live.community_id === shown.community_id && live.recipient_id === shown.recipient_id;

const savedBundle = (bundle: MessageBundle) =>
  Effect.flatMap(findSavedBundle(bundle), (live) =>
    sameScope(live.values, bundle.values)
      ? Effect.succeed(live)
      : Effect.fail(invalidBundle("scope")),
  );

export const messageBundleText = (bundle: MessageBundle) =>
  Effect.gen(function* () {
    const note = yield* savedBundle(bundle);
    return yield* NoteStore.use((store) => store.readBody(note.path));
  });

export type BundleReview = {
  readonly text: string;
  readonly attachmentPaths: readonly string[];
};

const verifyHandoff = (
  values: MessageBundle["values"],
  originals: Parameters<typeof bundlePreviewContent>[1],
) =>
  Effect.gen(function* () {
    const { title, community_id, recipient_id, draft_ids, matter_ids, language } = values;
    if (
      title === undefined ||
      community_id === undefined ||
      recipient_id === undefined ||
      draft_ids === undefined
    ) {
      return yield* Effect.fail(invalidBundle("scope"));
    }
    const live = yield* bundlePreviewContent(
      {
        occasion: title,
        communityId: community_id,
        recipientId: recipient_id,
        draftIds: draft_ids,
        language,
      },
      originals,
    );
    const currentMatters = [...new Set(live.items.flatMap((item) => item.matterIds))];
    if (!Equal.equals(matter_ids, currentMatters))
      return yield* Effect.fail(invalidBundle("scope"));
    return live;
  });

const sameProvenance = (live: MessageBundle["values"], shown: MessageBundle["values"]): boolean =>
  live.title === shown.title &&
  live.language === shown.language &&
  Equal.equals(live.draft_ids, shown.draft_ids) &&
  Equal.equals(live.matter_ids, shown.matter_ids);

const approvedBundle = (
  bundle: MessageBundle,
  review: BundleReview,
  originals: Parameters<typeof bundlePreviewContent>[1],
) =>
  Effect.gen(function* () {
    const note = yield* savedBundle(bundle);
    if (!sameProvenance(note.values, bundle.values)) {
      return yield* Effect.fail(invalidBundle("stale"));
    }
    const paths = note.values.attachment_paths ?? [];
    const text = yield* NoteStore.use((store) => store.readBody(note.path));
    if (text !== review.text || !Equal.equals(paths, review.attachmentPaths)) {
      return yield* Effect.fail(invalidBundle("stale"));
    }
    const live = yield* verifyHandoff(note.values, originals);
    return { note, paths, text, live };
  });

type ApprovedBundle = Effect.Success<ReturnType<typeof approvedBundle>>;

/** Holds decision state stable over an approved handoff or recording its actual dispatch. */
export const withApprovedBundle = <A, E, R>(
  bundle: MessageBundle,
  review: BundleReview,
  use: (approved: ApprovedBundle) => Effect.Effect<A, E, R>,
) =>
  withDecisionCardPermit(
    Effect.gen(function* () {
      const approved = yield* approvedBundle(bundle, review, "scope");
      if (!canSelect(approved.live, approved.paths)) {
        return yield* Effect.fail(invalidBundle("attachment"));
      }
      return yield* use(approved);
    }),
  );

const clipboardText = (content: string) =>
  Clipboard.use((clipboard) => Effect.as(clipboard.write(content), content));

export const copyMessageBundle = (bundle: MessageBundle, review: BundleReview) =>
  withDecisionCardPermit(
    Effect.flatMap(approvedBundle(bundle, review, "none"), ({ text }) => clipboardText(text)),
  );

const missingOriginal = (path: string): BundleAttachment => ({
  path,
  name: path.slice(path.lastIndexOf("/") + 1),
  sourceId: "",
  disclosure: "stale",
});

export const readBundleAttachmentDisclosure = (bundle: MessageBundle, review: BundleReview) =>
  Effect.map(approvedBundle(bundle, review, "disclosure"), ({ paths, live }) =>
    paths.map((path) => live.attachments.find((row) => row.path === path) ?? missingOriginal(path)),
  );

export const copyMessageBundleAttachments = (
  bundle: MessageBundle,
  review: BundleReview,
  selectedPaths: readonly string[] = review.attachmentPaths,
) =>
  withDecisionCardPermit(
    Effect.gen(function* () {
      const { paths, live } = yield* approvedBundle(bundle, review, "disclosure");
      if (!canSelect(live, selectedPaths) || !selectedPaths.every((path) => paths.includes(path))) {
        return yield* Effect.fail(invalidBundle("attachment"));
      }
      const restricted = live.attachments.some(
        (row) => selectedPaths.includes(row.path) && row.disclosure !== undefined,
      );
      if (selectedPaths.length === 0 || restricted) {
        return yield* Effect.fail(invalidBundle("disclosure"));
      }
      return yield* clipboardText(messageBundleAttachmentText(selectedPaths));
    }),
  ).pipe(withOriginalRetentionPermit);
