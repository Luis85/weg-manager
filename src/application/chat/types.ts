export type ChatKind = "matter" | "source";

export type ChatContextChoice = {
  readonly id: string;
  readonly title: string;
  readonly kind: ChatKind;
};

export type ChatExcerpt = ChatContextChoice & { readonly text: string };
export type ChatIssue = "limit" | "network" | "unavailable";

export type ChatTurn = {
  readonly communityId: string;
  readonly prompt: string;
  readonly answer: string;
  readonly contextIds: readonly string[];
  readonly stamp: string;
  readonly status: "completed" | "cancelled" | "failed";
  readonly issue?: ChatIssue;
};

export type ChatPromptInput = {
  readonly communityId: string;
  readonly prompt: string;
  readonly contextIds: readonly string[];
  readonly history: readonly ChatTurn[];
};

export type ChatPreview = {
  readonly communityId: string;
  readonly communityName: string;
  readonly prompt: string;
  readonly context: readonly ChatExcerpt[];
  readonly history: readonly ChatTurn[];
  readonly basis: string;
};
