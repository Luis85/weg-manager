import { Effect } from "effect";
import { communityType } from "../../domain/communities";
import { contactType } from "../../domain/contacts";
import { matterType } from "../../domain/matters";
import {
  assembleMessageBundle,
  validateMessageBundleInput,
  type BoardProfile,
  type BundleLanguage,
  type MessageBundleInput,
} from "../../domain/outbox";
import { decisionCardType, messageDraftType } from "../../domain/week";
import { recordId } from "../../domain/notes";
import { IdGenerator, NoteStore } from "../notes";
import { Messages } from "../shell";
import { attachmentDisclosure, availableAttachments } from "./attachments";
import { candidateFor, draftScope, outboxIndex } from "./candidates";
import { invalidBundle, requireLive } from "./live-records";
import type { MessageBundlePreview } from "./types";

type Index = Effect.Success<typeof outboxIndex>;
type Community = Effect.Success<ReturnType<typeof loadCommunity>>;
type Contact = Effect.Success<ReturnType<typeof loadContact>>;

const loadCommunity = (index: Index, id: string) =>
  requireLive(communityType, index.communities, id);
const loadContact = (index: Index, id: string) => requireLive(contactType, index.contacts, id);

type Selection = {
  readonly index: Index;
  readonly community: Community;
  readonly contact: Contact;
  readonly language: BundleLanguage;
};

const selectedItem = (selection: Selection, id: string) =>
  Effect.gen(function* () {
    const { index, community, contact, language } = selection;
    const draft = yield* requireLive(messageDraftType, index.drafts, id);
    const scope = draftScope(draft);
    if (scope?.communityId !== community.id || scope.recipientId !== contact.id) {
      return yield* Effect.fail(invalidBundle("scope"));
    }
    const card = yield* requireLive(decisionCardType, index.cards, scope.cardId);
    const candidate = candidateFor(draft, scope, card, community, contact, language);
    if (candidate === undefined) return yield* Effect.fail(invalidBundle("scope"));
    const store = yield* NoteStore;
    const text = (yield* store.readBody(draft.path)).trim();
    if (text === "") return yield* Effect.fail(invalidBundle("missing-text"));
    return { ...candidate, text };
  });

const validateIncludedMatters = (index: Index, community: string, matterIds: readonly string[]) =>
  Effect.forEach(
    matterIds,
    (id) =>
      Effect.flatMap(requireLive(matterType, index.matters, id), (matter) =>
        matter.values.community_id === community
          ? Effect.void
          : Effect.fail(invalidBundle("scope")),
      ),
    { discard: true },
  );

const profileOf = ({
  board_name,
  board_role,
  closing_de,
  closing_en,
}: BoardProfile): BoardProfile => ({
  board_name,
  board_role,
  closing_de,
  closing_en,
});

/** Rebuilds the same preview from the actual current vault data for approval and for the commit. */
export const bundlePreviewContent = (
  input: MessageBundleInput,
  originals: "scope" | "disclosure" | "none" = "scope",
) =>
  Effect.gen(function* () {
    const issues = validateMessageBundleInput(input);
    const issue = issues.occasion ?? issues.draftIds;
    if (issue !== undefined) return yield* Effect.fail(invalidBundle(issue));
    const index = yield* outboxIndex;
    const community = yield* loadCommunity(index, input.communityId);
    const contact = yield* loadContact(index, input.recipientId);
    const { shell } = yield* Messages;
    const items = yield* Effect.forEach(input.draftIds, (id) =>
      selectedItem({ index, community, contact, language: shell.language }, id),
    );
    const matters = [...new Set(items.flatMap((item) => item.matterIds))];
    yield* validateIncludedMatters(index, community.id, matters);
    const profile = profileOf(community.values);
    const language = input.language ?? items[0]?.language ?? shell.language;
    const attachmentQuery =
      originals === "disclosure" ? attachmentDisclosure : availableAttachments;
    return {
      input: { ...input, occasion: input.occasion.trim(), draftIds: [...input.draftIds] },
      items,
      profile,
      language,
      text: assembleMessageBundle(
        items.map((item) => item.text),
        profile,
        language,
      ),
      attachments:
        originals === "none" ? [] : yield* attachmentQuery(community.id, matters, index.matters),
    };
  });

/** One preview id can be approved repeatedly; each independently opened preview gets a new id. */
export const previewMessageBundle = (input: MessageBundleInput) =>
  Effect.gen(function* () {
    const content = yield* bundlePreviewContent(input, "disclosure");
    const id = recordId("message-bundle", yield* IdGenerator.use(({ uuid }) => uuid));
    return { id, ...content } satisfies MessageBundlePreview;
  });
