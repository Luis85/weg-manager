import { Effect, Equal, Stream } from "effect";
import { communityType, type CommunityFields } from "../../domain/communities";
import { contactType, type ContactFields } from "../../domain/contacts";
import { matterType } from "../../domain/matters";
import type { EditableRecord } from "../../domain/notes";
import type { BundleLanguage } from "../../domain/outbox";
import {
  canReceiveDecisionDraft,
  decisionCardType,
  followUpState,
  messageDraftType,
  type DecisionCardFields,
} from "../../domain/week";
import { fileNameOf, noteChanges, noteSnapshot } from "../notes";
import { Messages } from "../shell";
import { indexed } from "./live-records";
import type { OutboxCandidate } from "./types";

export const outboxIndex = Effect.all({
  communities: noteSnapshot(communityType),
  contacts: noteSnapshot(contactType),
  matters: noteSnapshot(matterType),
  cards: noteSnapshot(decisionCardType),
  drafts: noteSnapshot(messageDraftType),
});

type OutboxIndex = Effect.Success<typeof outboxIndex>;
type IndividualDraft = EditableRecord<typeof messageDraftType.fields>;

export const draftScope = (draft: IndividualDraft) => {
  const { community_id, recipient_ids, matter_ids, decision_card_id } = draft.values;
  const recipientId = recipient_ids?.[0];
  if (
    community_id === undefined ||
    recipientId === undefined ||
    matter_ids === undefined ||
    decision_card_id === undefined
  ) {
    return undefined;
  }
  return {
    communityId: community_id,
    recipientId,
    matterIds: matter_ids,
    cardId: decision_card_id,
  };
};

type DraftScope = NonNullable<ReturnType<typeof draftScope>>;

export const candidateFor = (
  draft: IndividualDraft,
  scope: DraftScope,
  card: EditableRecord<DecisionCardFields>,
  community: EditableRecord<CommunityFields>,
  contact: EditableRecord<ContactFields>,
  language: BundleLanguage,
): OutboxCandidate | undefined => {
  if (!canReceiveDecisionDraft(contact.values, scope.communityId)) return undefined;
  if (followUpState(draft.values, card.values) !== "current") return undefined;
  if (!Equal.equals(card.values.matter_ids, scope.matterIds)) return undefined;
  return {
    id: draft.id,
    path: draft.path,
    title: draft.values.title ?? fileNameOf(draft.path),
    communityId: scope.communityId,
    communityLabel: community.values.name ?? fileNameOf(community.path),
    recipientId: scope.recipientId,
    recipientLabel: contact.values.name ?? fileNameOf(contact.path),
    matterIds: scope.matterIds,
    language: contact.values.language === "de" ? "de" : language,
  };
};

const candidateIn = (
  draft: IndividualDraft,
  index: OutboxIndex,
  language: BundleLanguage,
): OutboxCandidate | undefined => {
  const scope = draftScope(draft);
  if (scope === undefined) return undefined;
  const community = indexed(index.communities, scope.communityId);
  const contact = indexed(index.contacts, scope.recipientId);
  const card = indexed(index.cards, scope.cardId);
  if (community === undefined || contact === undefined || card === undefined) return undefined;
  if (
    !scope.matterIds.every(
      (id) => indexed(index.matters, id)?.values.community_id === scope.communityId,
    )
  ) {
    return undefined;
  }
  return candidateFor(draft, scope, card, community, contact, language);
};

export const outboxCandidates = Effect.gen(function* () {
  const index = yield* outboxIndex;
  const { shell } = yield* Messages;
  return index.drafts.notes.flatMap((draft) => {
    if (draft.kind !== "editable") return [];
    return candidateIn(draft, index, shell.language) ?? [];
  });
});

const signal = Stream.map(() => undefined);
const tracked = [
  noteChanges(communityType).pipe(signal),
  noteChanges(contactType).pipe(signal),
  noteChanges(matterType).pipe(signal),
  noteChanges(decisionCardType).pipe(signal),
  noteChanges(messageDraftType).pipe(signal),
];

export const outboxCandidatesChanges = Stream.mergeAll(tracked, {
  concurrency: tracked.length,
}).pipe(Stream.mapEffect(() => outboxCandidates));
