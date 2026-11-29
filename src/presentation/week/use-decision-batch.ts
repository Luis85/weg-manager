import { computed, shallowRef } from "vue";
import type { UserMessage } from "../../application/shell";
import { describeError } from "../../application/user-messages";
import { confirmDecisions, type DecisionCard } from "../../application/week";
import { useCommand, useMessages } from "../shell";
import { decisionChoiceLabel } from "./decision-options";

type Entry = { readonly choice: string; readonly note: string };

export type StagedDecision = Entry & {
  readonly id: string;
  readonly card: DecisionCard;
  readonly title: string;
  readonly label: string;
};

export type DecisionBatchResult = {
  readonly id: string;
  readonly title: string;
  readonly outcome: "confirmed" | "failed";
  readonly message?: UserMessage;
};

/** The list lives in this week view until the board member explicitly confirms it. */
export const useDecisionBatch = () => {
  const catalog = useMessages();
  const command = useCommand(confirmDecisions);
  const queued = shallowRef(new Map<string, StagedDecision>());
  const results = shallowRef<readonly DecisionBatchResult[]>([]);

  const stage = (card: DecisionCard, entry: Entry) => {
    if (card.id === undefined || command.pending.value) return;
    const label = decisionChoiceLabel(card.values, entry.choice);
    if (label === undefined) return;
    const item = { ...entry, id: card.id, card, title: card.values.title ?? card.fileName, label };
    queued.value = new Map(queued.value).set(card.id, item);
  };
  const remove = (id: string) => {
    if (command.pending.value) return;
    const next = new Map(queued.value);
    next.delete(id);
    queued.value = next;
  };

  const confirm = async () => {
    if (queued.value.size === 0 || command.pending.value) return;
    const items = [...queued.value.values()];
    const outcome = await command.run(items);
    if (outcome._tag !== "success") return;
    results.value = outcome.value.flatMap((result) => {
      const item = result.id === undefined ? undefined : queued.value.get(result.id);
      if (item === undefined) return [];
      const row = { id: item.id, title: item.title, outcome: result.outcome };
      if (result.outcome === "confirmed") {
        remove(item.id);
        return [row];
      }
      return [{ ...row, message: describeError(result.error, catalog) }];
    });
  };

  return {
    entries: computed(() => [...queued.value.values()]),
    get: (card: DecisionCard | undefined) => queued.value.get(card?.id ?? ""),
    pending: command.pending,
    message: command.message,
    results,
    stage,
    remove,
    confirm,
  };
};
