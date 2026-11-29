import { computed, shallowRef } from "vue";
import type { UserMessage } from "../../application/shell";
import { describeError } from "../../application/user-messages";
import { prepareDecisionFollowUps } from "../../application/week";
import { useCommand, useMessages } from "../shell";
import type { FollowUpArtifact } from "./follow-up-artifacts";

type Request = Parameters<typeof prepareDecisionFollowUps>[0][number];
type Preview = Omit<Request, "card"> & {
  readonly todoTitle: string;
  readonly recipientName?: string;
};

export type FollowUpApproval = Preview & { readonly card: Request["card"] };
export type QueuedFollowUp = FollowUpApproval & { readonly id: string; readonly title: string };

export type FollowUpResult = {
  readonly id: string;
  readonly title: string;
  readonly outcome: "prepared" | "partial" | "failed";
  readonly artifacts: readonly FollowUpArtifact[];
  readonly error?: UserMessage;
};

export const useFollowUpBatch = () => {
  const catalog = useMessages();
  const command = useCommand(prepareDecisionFollowUps);
  const queued = shallowRef(new Map<string, QueuedFollowUp>());
  const results = shallowRef<readonly FollowUpResult[]>([]);
  const stage = (entry: FollowUpApproval) => {
    const { id } = entry.card;
    if (id === undefined || command.pending.value) return;
    queued.value = new Map(queued.value).set(id, {
      ...entry,
      id,
      title: entry.card.values.title ?? entry.card.fileName,
    });
  };
  const remove = (id: string) => {
    if (command.pending.value) return;
    queued.value = new Map([...queued.value].filter(([key]) => key !== id));
  };
  const prepare = async () => {
    if (queued.value.size === 0 || command.pending.value) return;
    const result = await command.run([...queued.value.values()]);
    if (result._tag !== "success") return;
    results.value = result.value.flatMap((row) => {
      const item = row.id === undefined ? undefined : queued.value.get(row.id);
      if (item === undefined) return [];
      const artifacts: FollowUpArtifact[] = [];
      if (row.outcome !== "failed") {
        const title = row.todo.frontmatter?.["title"];
        artifacts.push({
          path: row.todo.path,
          title: typeof title === "string" ? title : item.todoTitle,
          kind: "todo",
        });
      }
      if (row.outcome === "prepared" && row.message !== undefined) {
        artifacts.push({
          path: row.message.path,
          kind: "message",
        });
      }
      const summary = { id: item.id, title: item.title, outcome: row.outcome, artifacts };
      if (row.outcome === "prepared") {
        remove(item.id);
        return [summary];
      }
      return [{ ...summary, error: describeError(row.error, catalog) }];
    });
  };
  return {
    entries: computed(() => [...queued.value.values()]),
    get: (id: string | undefined) => queued.value.get(id ?? ""),
    results,
    pending: command.pending,
    message: command.message,
    stage,
    remove,
    prepare,
  };
};
