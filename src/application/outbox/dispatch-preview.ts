import { Effect } from "effect";
import { recordId } from "../../domain/notes";
import type { BundleLanguage, DispatchOrigin } from "../../domain/outbox";
import { IdGenerator } from "../notes";
import { today } from "../shell";
import {
  invalidDispatch,
  matchingResend,
  requireShownDispatch,
  type Dispatch,
} from "./dispatch-records";
import { withApprovedBundle, type BundleReview, type MessageBundle } from "./message-bundles";
import { type OwnerInformation } from "./owner-information-records";
import {
  withApprovedOwnerInformation,
  type OwnerInformationPreview,
} from "./owner-information-review";

type BundleSource = {
  readonly kind: "message-bundle";
  readonly record: MessageBundle;
  readonly review: BundleReview;
};
type OwnerSource = {
  readonly kind: "owner-information";
  readonly record: OwnerInformation;
  readonly review: OwnerInformationPreview;
};
type DispatchSource = BundleSource | OwnerSource;

export type DispatchSnapshot = {
  readonly origin: DispatchOrigin;
  readonly title: string;
  readonly communityId: string;
  readonly matterIds: readonly string[];
  readonly attachmentPaths: readonly string[];
  readonly recipient:
    | { readonly kind: "contact"; readonly id: string; readonly label: string }
    | { readonly kind: "owner-circle" };
  readonly text?: string;
  readonly texts: readonly { readonly language: BundleLanguage; readonly text: string }[];
};

export type DispatchPreview = DispatchSnapshot & {
  readonly id: string;
  readonly source: DispatchSource;
  readonly defaultDate: string;
  readonly resendOfId?: string | undefined;
};

const approvedBundle = <A, E, R>(
  source: BundleSource,
  use: (snapshot: DispatchSnapshot) => Effect.Effect<A, E, R>,
) =>
  withApprovedBundle(source.record, source.review, ({ note, paths, text, live }) =>
    Effect.gen(function* () {
      const first = live.items[0];
      const title = note.values.title;
      const matterIds = note.values.matter_ids;
      if (
        first === undefined ||
        title === undefined ||
        matterIds === undefined ||
        text.trim() === ""
      ) {
        return yield* Effect.fail(invalidDispatch("scope"));
      }
      return yield* use({
        origin: { kind: source.kind, id: note.id },
        title,
        communityId: first.communityId,
        matterIds,
        attachmentPaths: paths,
        recipient: { kind: "contact", id: first.recipientId, label: first.recipientLabel },
        text,
        texts: [],
      });
    }),
  );

const approvedOwner = <A, E, R>(
  source: OwnerSource,
  use: (snapshot: DispatchSnapshot) => Effect.Effect<A, E, R>,
) => {
  const id = source.record.id;
  if (id === undefined) return Effect.fail(invalidDispatch("scope"));
  return withApprovedOwnerInformation(source.record, source.review, ({ content }) =>
    use({
      origin: { kind: source.kind, id },
      title: content.title,
      communityId: content.community_id,
      matterIds: content.matter_ids,
      attachmentPaths: content.attachment_paths,
      recipient: { kind: "owner-circle" },
      texts: [
        { language: "de", text: content.text_de },
        { language: "en", text: content.text_en },
      ],
    }),
  );
};

/** The source permit covers the consumer so the plugin cannot edit a reviewed source mid-commit. */
export const withDispatchSource = <A, E, R>(
  source: DispatchSource,
  use: (snapshot: DispatchSnapshot) => Effect.Effect<A, E, R>,
) =>
  Effect.gen(function* () {
    return yield* source.kind === "message-bundle"
      ? approvedBundle(source, use)
      : approvedOwner(source, use);
  });

const previewDispatch = (source: DispatchSource, resend?: Dispatch) =>
  withDispatchSource(source, (snapshot) =>
    Effect.gen(function* () {
      if (resend !== undefined) {
        const prior = yield* requireShownDispatch(resend);
        if (!matchingResend(prior, snapshot.origin, snapshot.communityId)) {
          return yield* Effect.fail(invalidDispatch("scope"));
        }
      }
      const generated = yield* IdGenerator.use(({ uuid }) => uuid);
      return {
        ...snapshot,
        id: recordId("dispatch", generated),
        source,
        defaultDate: yield* today,
        resendOfId: resend?.id,
      } satisfies DispatchPreview;
    }),
  );

export const previewBundleDispatch = (
  record: MessageBundle,
  review: BundleReview,
  resend?: Dispatch,
) => previewDispatch({ kind: "message-bundle", record, review }, resend);

export const previewOwnerDispatch = (
  record: OwnerInformation,
  review: OwnerInformationPreview,
  resend?: Dispatch,
) => previewDispatch({ kind: "owner-information", record, review }, resend);
