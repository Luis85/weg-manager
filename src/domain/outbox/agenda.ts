export type AgendaRequest = {
  readonly communityId: string;
  readonly cardIds: readonly string[];
};

export const validAgendaSelection = ({ communityId, cardIds }: AgendaRequest) =>
  communityId !== "" && cardIds.length > 0 && new Set(cardIds).size === cardIds.length;
