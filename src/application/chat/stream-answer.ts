import { Effect, Stream } from "effect";
import { CHAT_MAX_ANSWER } from "../../domain/chat";
import { chatError, type ChatError } from "./errors";
import type { ChatIssue } from "./types";

export const cancellation = (signal: AbortSignal) =>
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

export const readAnswer = (
  stream: Stream.Stream<string, ChatError>,
  signal: AbortSignal,
  onDelta: (answer: string) => Effect.Effect<void>,
) =>
  Effect.gen(function* () {
    let answer = "";
    const receive = Stream.runForEach(stream, (chunk) =>
      Effect.suspend(() => {
        const remaining = CHAT_MAX_ANSWER - answer.length;
        answer += chunk.slice(0, remaining);
        const bound = chunk.length > remaining ? Effect.fail(chatError("limit")) : Effect.void;
        return Effect.andThen(onDelta(answer), bound);
      }),
    );
    const result = yield* Effect.result(
      Effect.raceFirst(Effect.as(receive, "completed" as const), cancellation(signal)),
    );
    return result._tag === "Failure"
      ? { status: "failed" as const, answer, issue: issueOf(result.failure) }
      : { status: result.success, answer };
  });
