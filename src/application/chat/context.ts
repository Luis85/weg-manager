import { Effect, Schema } from "effect";
import {
  CHAT_MAX_ANSWER,
  CHAT_MAX_HISTORY,
  CHAT_MAX_SELECTION,
  validChatPrompt,
} from "../../domain/chat";
import { communityType } from "../../domain/communities";
import { UNKNOWN_SOURCE, matterType, sourceType } from "../../domain/matters";
import {
  parseRecordId,
  utcMoment,
  type NoteFields,
  type NoteType,
  type PartialValues,
} from "../../domain/notes";
import { reviewedSourceText } from "../matters";
import {
  noteSnapshot,
  readOptionalRecord,
  sha256,
  type NoteSnapshot,
  type NoteStore,
  type NoteWriteError,
  type NoteWriteRefusedError,
} from "../notes";
import { Messages } from "../shell";
import { chatError } from "./errors";
import type {
  ChatContextChoice,
  ChatExcerpt,
  ChatPreview,
  ChatPromptInput,
  ChatTurn,
} from "./types";

const EXCERPT_LENGTH = 4_000;
const HISTORY_LENGTH = 40_000;
const utf8 = new TextEncoder();
const isMoment = Schema.is(utcMoment);

const onlyReady = <F extends NoteFields>(type: NoteType<F>) =>
  Effect.flatMap(noteSnapshot(type), (index) =>
    index.ready && index.failure === undefined
      ? Effect.succeed(index)
      : Effect.fail(chatError("scope")),
  );

const live = <F extends NoteFields>(type: NoteType<F>, index: NoteSnapshot<F>, id: string) => {
  const row = index.byId.get(id);
  return row?.kind === "editable" ? readOptionalRecord(type, row) : Effect.succeed(undefined);
};

export const chatCommunityName = (id: string) =>
  Effect.gen(function* () {
    const communities = yield* onlyReady(communityType);
    const community = yield* live(communityType, communities, id);
    const name = community?.values.name;
    return name === undefined ? yield* Effect.fail(chatError("scope")) : name;
  });

const chatScope = (communityId: string) =>
  Effect.all({
    communityName: chatCommunityName(communityId),
    matters: onlyReady(matterType),
    sources: onlyReady(sourceType),
  }).pipe(Effect.map((scope) => ({ ...scope, communityId })));

type Scope = Effect.Success<ReturnType<typeof chatScope>>;
type Evidence = ChatExcerpt & { readonly proof?: string };

const matterInScope = ({ matters, communityId }: Scope, id: string) =>
  Effect.map(live(matterType, matters, id), (matter) =>
    matter?.values.community_id === communityId ? matter : undefined,
  );

const excerptText = (body: string) => {
  const limited = body.replace(/\r\n?/gu, "\n").trim().slice(0, EXCERPT_LENGTH);
  const ending = limited.charCodeAt(limited.length - 1);
  return ending >= 0xd800 && ending <= 0xdbff ? limited.slice(0, -1) : limited;
};

const confirmedDue = ({
  due_checked,
  due_on,
  due_source,
}: PartialValues<typeof matterType.fields>) =>
  due_checked === "confirmed" && due_source !== undefined && due_source !== UNKNOWN_SOURCE
    ? due_on
    : undefined;

const matterExcerpt = (scope: Scope, id: string) =>
  Effect.gen(function* () {
    const matter = yield* matterInScope(scope, id);
    if (matter === undefined) return undefined;
    const { outcome, topic, status, next_step } = matter.values;
    if (
      outcome === undefined ||
      topic === undefined ||
      status === undefined ||
      next_step === undefined
    )
      return undefined;
    const { fields, statuses } = (yield* Messages).matters;
    const facts = [
      `${fields.topic}: ${topic}`,
      `${fields.status}: ${statuses[status]}`,
      `${fields.next_step}: ${next_step}`,
    ];
    const due = confirmedDue(matter.values);
    if (due !== undefined) facts.push(`${fields.due_on}: ${due}`);
    return {
      id,
      title: outcome,
      kind: "matter",
      text: excerptText(facts.join("\n")),
    } satisfies Evidence;
  });

const sourceExcerpt = (scope: Scope, id: string) =>
  Effect.gen(function* () {
    const source = yield* live(sourceType, scope.sources, id);
    if (source?.values.community_id !== scope.communityId || source.values.subject === undefined)
      return undefined;
    if (source.issues.some(({ key }) => key === "matter_ids")) return undefined;
    const linked = yield* Effect.forEach(
      source.values.matter_ids ?? [],
      (matterId) => matterInScope(scope, matterId),
      { concurrency: 4 },
    );
    if (linked.some((matter) => matter === undefined)) return undefined;
    const reviewed = yield* reviewedSourceText(source);
    const selected = excerptText(source.body);
    return reviewed?.classification === "information" && selected !== ""
      ? ({
          id,
          title: source.values.subject,
          kind: "source",
          text: selected,
          proof: reviewed.proof,
        } satisfies Evidence)
      : undefined;
  });

const evidence = (
  scope: Scope,
  id: string,
): Effect.Effect<
  Evidence | undefined,
  NoteWriteError | NoteWriteRefusedError,
  NoteStore | Messages
> => {
  const type = parseRecordId(id)?.type;
  if (type === "matter") return matterExcerpt(scope, id);
  if (type === "source") return sourceExcerpt(scope, id);
  return Effect.succeed(undefined);
};

const scopedIds = (index: Scope["matters"] | Scope["sources"], communityId: string) =>
  index.notes.flatMap((note) =>
    note.kind === "editable" && note.values.community_id === communityId ? [note.id] : [],
  );

export const chatContextOptions = (communityId: string) =>
  Effect.gen(function* () {
    const scope = yield* chatScope(communityId);
    const rows = yield* Effect.forEach(
      [...scopedIds(scope.matters, communityId), ...scopedIds(scope.sources, communityId)],
      (id) => evidence(scope, id),
      { concurrency: 4 },
    );
    return rows.flatMap((row): ChatContextChoice[] =>
      row === undefined ? [] : [{ id: row.id, title: row.title, kind: row.kind }],
    );
  });

const validId = (id: string) => {
  const type = parseRecordId(id)?.type;
  return type === "matter" || type === "source";
};

const validRefs = (ids: readonly string[]) =>
  ids.length <= CHAT_MAX_SELECTION && new Set(ids).size === ids.length && ids.every(validId);

const turnStatus = Schema.is(Schema.Literals(["completed", "cancelled", "failed"]));
const issueCode = Schema.is(Schema.Literals(["limit", "network", "unavailable"]));

export const validChatTurns = (communityId: string, turns: readonly ChatTurn[]): boolean =>
  turns.length <= CHAT_MAX_HISTORY &&
  turns.every(
    (turn) =>
      turn.communityId === communityId &&
      isMoment(turn.stamp) &&
      validChatPrompt(turn.prompt) &&
      typeof turn.answer === "string" &&
      turn.answer.length <= CHAT_MAX_ANSWER &&
      turnStatus(turn.status) &&
      (turn.issue === undefined || issueCode(turn.issue)) &&
      validRefs(turn.contextIds),
  );

const fitsPrompt = ({ communityId, prompt, contextIds, history }: ChatPromptInput) =>
  validChatPrompt(prompt) &&
  validRefs(contextIds) &&
  history.length < CHAT_MAX_HISTORY &&
  validChatTurns(communityId, history) &&
  history.reduce((size, turn) => size + turn.prompt.length + turn.answer.length, 0) <=
    HISTORY_LENGTH;

const turnSnapshot = ({
  communityId,
  prompt,
  answer,
  contextIds,
  stamp,
  status,
  issue,
}: ChatTurn): ChatTurn => ({
  communityId,
  prompt,
  answer,
  contextIds: [...contextIds],
  stamp,
  status,
  ...(issue === undefined ? {} : { issue }),
});

export const prepareChatPrompt = (input: ChatPromptInput) =>
  Effect.gen(function* () {
    if (!fitsPrompt(input)) return yield* Effect.fail(chatError("input"));
    const { communityId, prompt, contextIds, history } = input;
    const scope = yield* chatScope(communityId);
    const ids = [...new Set([...contextIds, ...history.flatMap((turn) => turn.contextIds)])];
    const reviewed = yield* Effect.forEach(
      ids,
      (id) => {
        return Effect.flatMap(evidence(scope, id), (entry) =>
          entry === undefined ? Effect.fail(chatError("scope")) : Effect.succeed(entry),
        );
      },
      { concurrency: 4 },
    );
    const selected = reviewed.slice(0, contextIds.length);
    const content = {
      communityId,
      communityName: scope.communityName,
      prompt: prompt.trim(),
      context: selected.map(({ id, title, kind, text }) => ({ id, title, kind, text })),
      history: history.map(turnSnapshot),
    };
    const basis = yield* sha256(
      utf8.encode(JSON.stringify([content, reviewed.map(({ proof }) => proof)])),
    );
    const preview: ChatPreview = { ...content, basis };
    return preview;
  });
