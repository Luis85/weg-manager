import { Clock, Effect } from "effect";
import { conversationType } from "../../domain/chat";
import { recordFileName, recordId } from "../../domain/notes";
import { IdGenerator, NoteStore, recordFolder } from "../notes";
import { Messages, SettingsService } from "../shell";
import { chatCommunityName, validChatTurns } from "./context";
import { chatError } from "./errors";
import type { ChatTurn } from "./types";

type TranscriptLabels = {
  readonly title: string;
  readonly prompt: string;
  readonly answer: string;
  readonly context: string;
  readonly status: Readonly<Record<ChatTurn["status"], string>>;
};

const literalLines = (value: string) =>
  value
    .replace(/\r\n?/gu, "\n")
    .split("\n")
    .map((line) => "    " + line)
    .join("\n");

const role = (label: string, value: string) => `### ${label}\n\n${literalLines(value)}`;

const transcriptTurn = (
  { prompt, answer, contextIds, stamp, status }: ChatTurn,
  labels: TranscriptLabels,
) => {
  const parts = [`## ${stamp} · ${labels.status[status]}`, role(labels.prompt, prompt)];
  if (answer !== "") parts.push(role(labels.answer, answer));
  if (contextIds.length > 0) parts.push(role(labels.context, contextIds.join("\n")));
  return parts.join("\n\n");
};

const byPrefix = (ids: readonly string[], prefix: "matter-" | "source-") =>
  ids.filter((entry) => entry.startsWith(prefix));

export const saveChatConversation = ({
  communityId,
  turns,
}: {
  readonly communityId: string;
  readonly turns: readonly ChatTurn[];
}) =>
  Effect.gen(function* () {
    if (turns.length === 0 || !validChatTurns(communityId, turns))
      return yield* Effect.fail(chatError("save"));
    yield* chatCommunityName(communityId).pipe(Effect.mapError(() => chatError("save")));
    const labels = (yield* Messages).chat.transcript;
    const body = [`# ${labels.title}`, ...turns.map((turn) => transcriptTurn(turn, labels))].join(
      "\n\n",
    );
    const ids = [...new Set(turns.flatMap((turn) => turn.contextIds))];
    const matters = byPrefix(ids, "matter-");
    const sources = byPrefix(ids, "source-");
    const created = new Date(yield* Clock.currentTimeMillis).toISOString();
    const id = recordId("conversation", yield* IdGenerator.use((generator) => generator.uuid));
    const settings = yield* SettingsService.use((service) => service.current);
    const store = yield* NoteStore;
    return yield* store.create({
      folder: recordFolder(settings.rootFolder, conversationType),
      name: recordFileName(`${labels.title} ${created.slice(0, 10)}`, id),
      frontmatter: conversationType.newFrontmatter(id, {
        community_id: communityId,
        created_at: created,
        ...(matters.length === 0 ? {} : { matter_ids: matters }),
        ...(sources.length === 0 ? {} : { source_ids: sources }),
      }),
      body,
    });
  });
