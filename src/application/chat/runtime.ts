import { Clock, Context, Effect, Equal, Layer, Semaphore, Stream } from "effect";
import { CHAT_MAX_ANSWER } from "../../domain/chat";
import { withOriginalRetentionPermit } from "../matters";
import { prepareChatPrompt } from "./context";
import { chatError, type ChatError } from "./errors";
import { ChatRuntimeProbe } from "./runtime-probe";
import type { ChatIssue, ChatPreview, ChatTurn } from "./types";

type RuntimeStatus = "unavailable" | "subscription";
type Request = Pick<ChatPreview, "communityName" | "prompt" | "context"> & {
  readonly history: readonly Pick<ChatTurn, "prompt" | "answer">[];
};

/** The host must attest an eligible runtime before accepting a request. */
export class ChatRuntime extends Context.Service<
  ChatRuntime,
  {
    readonly status: Effect.Effect<RuntimeStatus>;
    stream(request: Request): Stream.Stream<string, ChatError>;
  }
>()("weg-manager/application/ChatRuntime") {}

export const offlineChatRuntime = Layer.succeed(ChatRuntime, {
  status: Effect.succeed<RuntimeStatus>("unavailable"),
  stream: () => Stream.fail(chatError("unavailable")),
});

class ActiveChat extends Context.Service<
  ActiveChat,
  {
    readonly host: ChatRuntime["Service"];
    readonly probe: ChatRuntimeProbe["Service"];
    readonly lock: Semaphore.Semaphore;
  }
>()("weg-manager/application/ActiveChat") {}

export const chatRuntimeLayer = Layer.effect(
  ActiveChat,
  Effect.gen(function* () {
    return {
      host: yield* ChatRuntime,
      probe: yield* ChatRuntimeProbe,
      lock: yield* Semaphore.make(1),
    };
  }),
);

export const chatRuntimeStatus = ActiveChat.use(({ host }) => host.status);
export const inspectChatRuntime = ActiveChat.use(({ probe }) => probe.inspect);

const cancellation = (signal: AbortSignal) =>
  Effect.callback<"cancelled">((resume) => {
    const stop = () => resume(Effect.succeed("cancelled"));
    if (signal.aborted) {
      stop();
      return;
    }
    signal.addEventListener("abort", stop, { once: true });
    return Effect.sync(() => signal.removeEventListener("abort", stop));
  });

const issueOf = ({ reason }: ChatError): ChatIssue =>
  reason === "limit" || reason === "unavailable" ? reason : "network";

const readAnswer = (
  stream: Stream.Stream<string, ChatError>,
  signal: AbortSignal,
  onDelta: (answer: string) => void,
) =>
  Effect.gen(function* () {
    let answer = "";
    const receive = Stream.runForEach(stream, (chunk) =>
      Effect.suspend(() => {
        const remaining = CHAT_MAX_ANSWER - answer.length;
        answer += chunk.slice(0, remaining);
        onDelta(answer);
        return chunk.length > remaining ? Effect.fail(chatError("limit")) : Effect.void;
      }),
    );
    const result = yield* Effect.result(
      Effect.raceFirst(Effect.as(receive, "completed" as const), cancellation(signal)),
    );
    return result._tag === "Failure"
      ? { status: "failed" as const, answer, issue: issueOf(result.failure) }
      : { status: result.success, answer };
  });

export const runChat = (
  shown: ChatPreview,
  signal: AbortSignal,
  onDelta: (answer: string) => void,
) =>
  ActiveChat.use(({ host, lock }) =>
    Effect.gen(function* () {
      const run = Effect.gen(function* () {
        const contextIds = shown.context.map(({ id }) => id);
        const stamp = new Date(yield* Clock.currentTimeMillis).toISOString();
        const base = { communityId: shown.communityId, prompt: shown.prompt, contextIds, stamp };
        if (signal.aborted) return { ...base, status: "cancelled", answer: "" } satisfies ChatTurn;
        if ((yield* host.status) !== "subscription")
          return yield* Effect.fail(chatError("unavailable"));
        const current = yield* Effect.raceFirst(
          prepareChatPrompt({
            communityId: shown.communityId,
            prompt: shown.prompt,
            contextIds,
            history: shown.history,
          }).pipe(withOriginalRetentionPermit),
          cancellation(signal),
        );
        if (current === "cancelled" || signal.aborted)
          return { ...base, status: "cancelled", answer: "" } satisfies ChatTurn;
        if (!Equal.equals(shown, current)) return yield* Effect.fail(chatError("stale"));
        const { communityName, prompt, context, history } = current;
        const request = {
          communityName,
          prompt,
          context,
          history: history.map(({ prompt: previousPrompt, answer }) => ({
            prompt: previousPrompt,
            answer,
          })),
        };
        const response = yield* readAnswer(host.stream(request), signal, onDelta);
        return { ...base, ...response } satisfies ChatTurn;
      });
      const acquired = yield* lock.withPermitsIfAvailable(1)(run);
      return acquired._tag === "None" ? yield* Effect.fail(chatError("busy")) : acquired.value;
    }),
  );
