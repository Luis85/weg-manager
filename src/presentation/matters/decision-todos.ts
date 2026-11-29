import type { Todo } from "../../application/matters";
import type { DecisionCard } from "../../application/week";
import { followUpState } from "../../domain/week";

export type TodoDecisionOrigin = {
  readonly title: string;
  readonly path: string | undefined;
  readonly state: NonNullable<ReturnType<typeof followUpState>>;
};

export const todoDecisionOrigin = (
  todo: Todo,
  cards: ReadonlyMap<string | undefined, DecisionCard>,
): TodoDecisionOrigin | undefined => {
  const id = todo.values.decision_card_id;
  if (id === undefined) return undefined;
  const card = cards.get(id);
  if (card?.editable !== true) return { title: id, path: undefined, state: "needs-review" };
  const state = followUpState(todo.values, card.values) ?? "needs-review";
  if (card.values.community_id !== todo.values.community_id) {
    return { title: id, path: undefined, state };
  }
  return {
    title: card.values.title ?? card.fileName,
    path: card.path,
    state,
  };
};
