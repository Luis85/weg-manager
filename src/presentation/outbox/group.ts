import type { OutboxCandidate } from "../../application/outbox";

export type DraftGroup = {
  readonly key: string;
  readonly communityId: string;
  readonly communityLabel: string;
  readonly recipientId: string;
  readonly recipientLabel: string;
  readonly drafts: readonly OutboxCandidate[];
};

/** One proposal per compatible community and recipient; each draft can be deselected. */
export const groupDrafts = (drafts: readonly OutboxCandidate[]): readonly DraftGroup[] => {
  const groups = new Map<string, DraftGroup>();
  for (const draft of drafts) {
    const { communityId, communityLabel, recipientId, recipientLabel } = draft;
    const key = `${communityId}:${recipientId}`;
    const previous = groups.get(key);
    groups.set(key, {
      key,
      communityId,
      communityLabel,
      recipientId,
      recipientLabel,
      drafts: [...(previous?.drafts ?? []), draft],
    });
  }
  return [...groups.values()];
};
