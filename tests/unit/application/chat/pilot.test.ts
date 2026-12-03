import { Deferred, Effect, Fiber, Layer, Result, Stream } from "effect";
import { describe, expect, it, vi } from "vitest";
import {
  ChatPilotHost,
  chatPilotAvailable,
  chatPilotLayer,
  chatPilotReceipt,
  chatPilotReceiptChanges,
  inspectChatPilot,
  prepareChatPilot,
  runChatPilot,
  type ChatPilotReadiness,
} from "../../../../src/application/chat/pilot";
import { chatError } from "../../../../src/application/chat/errors";
import { catalogFor, messagesLayer } from "../../../../src/application/messages";
import { CHAT_MAX_ANSWER } from "../../../../src/domain/chat";

const consent = {
  personalPlan: true,
  creditsOff: true,
  isolatedEnvironment: true,
  requestApproved: true,
};
const signal = new AbortController().signal;
const ignore = () => undefined;

type Transport = ChatPilotHost["Service"]["stream"];

const fixture = (
  answers: ReturnType<Transport>,
  available = true,
  readiness: Effect.Effect<ChatPilotReadiness> = Effect.succeed("eligible"),
  transport: Transport = (_preview, dispatch) => Stream.unwrap(Effect.as(dispatch, answers)),
) => {
  const inspect = vi.fn<() => Effect.Effect<ChatPilotReadiness>>(() => readiness);
  const stream = vi.fn<Transport>(transport);
  const layer = chatPilotLayer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        Layer.succeed(ChatPilotHost, { available, inspect: Effect.suspend(inspect), stream }),
        messagesLayer("de"),
      ),
    ),
  );
  return { inspect, stream, layer };
};

const selectionFailure = (selected: Parameters<typeof prepareChatPilot>[0]) =>
  Effect.runPromise(
    Effect.flip(prepareChatPilot(selected)).pipe(Effect.provide(messagesLayer("en"))),
  );

describe("synthetic Windows chat pilot", () => {
  it("builds a fixed localized question and only the selected synthetic excerpts", async () => {
    const labels = catalogFor("de").chat.pilot;
    const prepared = await Effect.runPromise(
      prepareChatPilot(["response", "deadline"]).pipe(Effect.provide(messagesLayer("de"))),
    );
    expect(prepared).toEqual({
      prompt: labels.samplePrompt,
      context: [
        { id: "response", text: labels.samples.response.text },
        { id: "deadline", text: labels.samples.deadline.text },
      ],
    });
  });

  it("rejects empty or repeated selection", async () => {
    await expect(selectionFailure([])).resolves.toMatchObject({ reason: "input" });
    await expect(selectionFailure(["deadline", "deadline"])).resolves.toMatchObject({
      reason: "input",
    });
  });

  it("keeps availability and read-only inspection separate from permission to send", async () => {
    const f = fixture(Stream.make("Unexpected"), false);
    await Effect.runPromise(
      Effect.gen(function* () {
        expect(yield* chatPilotAvailable).toBe(false);
        expect(yield* inspectChatPilot).toBe("blocked");
        const shown = yield* prepareChatPilot(["deadline"]);
        expect(yield* runChatPilot(shown, consent, signal, ignore)).toMatchObject({
          attempted: false,
          issue: "unavailable",
        });
      }).pipe(Effect.provide(f.layer)),
    );
    expect(f.inspect).not.toHaveBeenCalled();
    expect(f.stream).not.toHaveBeenCalled();
  });

  it("requires all separate confirmations and refuses edits before inspecting the host", async () => {
    const f = fixture(Stream.make("Unexpected"));
    await Effect.runPromise(
      Effect.gen(function* () {
        const shown = yield* prepareChatPilot(["deadline"]);
        for (const key of [
          "personalPlan",
          "creditsOff",
          "isolatedEnvironment",
          "requestApproved",
        ] as const) {
          const failure = yield* Effect.flip(
            runChatPilot(shown, { ...consent, [key]: false }, signal, ignore),
          );
          expect(failure.reason).toBe("pilot-approval");
        }
        const changed = { ...shown, prompt: "Fremder Text" };
        expect(yield* Effect.flip(runChatPilot(changed, consent, signal, ignore))).toMatchObject({
          reason: "stale",
        });
      }).pipe(Effect.provide(f.layer)),
    );
    expect(f.inspect).not.toHaveBeenCalled();
    expect(f.stream).not.toHaveBeenCalled();
  });

  it("re-inspects before dispatch, sends a reconstructed preview, and consumes the one attempt", async () => {
    const f = fixture(Stream.make("Antwort", " mit Bezug"));
    const partials: string[] = [];
    await Effect.runPromise(
      Effect.gen(function* () {
        expect(yield* inspectChatPilot).toBe("eligible");
        const shown = yield* prepareChatPilot(["deadline"]);
        const reply = yield* runChatPilot(shown, consent, signal, (value) => partials.push(value));
        expect(reply).toEqual({
          attempted: true,
          answer: "Antwort mit Bezug",
          status: "completed",
        });
        expect(f.stream).toHaveBeenCalledExactlyOnceWith(shown, expect.anything());
        expect(f.stream.mock.calls[0]?.[0]).not.toBe(shown);
        expect(yield* chatPilotReceipt).toEqual({
          preview: shown,
          answer: "Antwort mit Bezug",
          status: "completed",
        });
        expect(yield* Effect.flip(runChatPilot(shown, consent, signal, ignore))).toMatchObject({
          reason: "pilot-used",
        });
      }).pipe(Effect.provide(f.layer)),
    );
    expect(f.inspect).toHaveBeenCalledTimes(2);
    expect(partials).toEqual(["Antwort", "Antwort mit Bezug"]);
  });

  it("blocks a fresh failed inspection even if an earlier inspection was eligible", async () => {
    let readiness: ChatPilotReadiness = "eligible";
    const f = fixture(
      Stream.make("Unexpected"),
      true,
      Effect.sync(() => readiness),
    );
    await Effect.runPromise(
      Effect.gen(function* () {
        expect(yield* inspectChatPilot).toBe("eligible");
        readiness = "blocked";
        const shown = yield* prepareChatPilot(["deadline"]);
        expect(yield* runChatPilot(shown, consent, signal, ignore)).toMatchObject({
          attempted: false,
          issue: "unavailable",
        });
        expect(yield* chatPilotReceipt).toBeUndefined();
        readiness = "eligible";
        expect(yield* runChatPilot(shown, consent, signal, ignore)).toMatchObject({
          status: "completed",
        });
      }).pipe(Effect.provide(f.layer)),
    );
    expect(f.inspect).toHaveBeenCalledTimes(3);
    expect(f.stream).toHaveBeenCalledOnce();
  });

  it("allows only one dispatch when two surfaces finish preflight together", async () => {
    const both = await Effect.runPromise(Deferred.make<void>());
    let checking = 0;
    const readiness = Effect.suspend(() => {
      checking += 1;
      const rendezvous = checking === 2 ? Deferred.succeed(both, undefined) : Deferred.await(both);
      return Effect.as(rendezvous, "eligible" as const);
    });
    const f = fixture(Stream.make("Fertig"), true, readiness);
    const attempts = await Effect.runPromise(
      Effect.gen(function* () {
        const shown = yield* prepareChatPilot(["response"]);
        const attempt = Effect.result(runChatPilot(shown, consent, signal, ignore));
        return yield* Effect.all([attempt, attempt], { concurrency: 2 });
      }).pipe(Effect.provide(f.layer)),
    );
    expect(attempts.map(({ _tag }) => _tag).toSorted()).toEqual(["Failure", "Success"]);
    const failure = attempts.find(Result.isFailure);
    expect(["busy", "pilot-used"]).toContain(failure?.failure.reason);
    expect(attempts.find(({ _tag }) => _tag === "Success")).toMatchObject({
      success: { status: "completed", answer: "Fertig" },
    });
    expect(f.stream).toHaveBeenCalledOnce();
  });

  it("preserves a partial cancelled response and consumes the started attempt", async () => {
    const controller = new AbortController();
    const cleanup = vi.fn<() => void>();
    const f = fixture(
      Stream.concat(Stream.make("Teil"), Stream.never).pipe(Stream.ensuring(Effect.sync(cleanup))),
    );
    await Effect.runPromise(
      Effect.gen(function* () {
        const shown = yield* prepareChatPilot(["deadline"]);
        const reply = yield* runChatPilot(shown, consent, controller.signal, () =>
          controller.abort(),
        );
        expect(reply).toEqual({ attempted: true, status: "cancelled", answer: "Teil" });
        expect(yield* chatPilotReceipt).toEqual({
          preview: shown,
          status: "cancelled",
          answer: "Teil",
        });
        expect(yield* Effect.flip(runChatPilot(shown, consent, signal, ignore))).toMatchObject({
          reason: "pilot-used",
        });
      }).pipe(Effect.provide(f.layer)),
    );
    expect(cleanup).toHaveBeenCalledOnce();
  });

  it("cancels a suspended preflight without consuming the request", async () => {
    const controller = new AbortController();
    const readiness = Effect.suspend(() => {
      if (controller.signal.aborted) return Effect.succeed("eligible" as const);
      controller.abort();
      return Effect.never;
    });
    const f = fixture(Stream.make("Fertig"), true, readiness);
    await Effect.runPromise(
      Effect.gen(function* () {
        const shown = yield* prepareChatPilot(["deadline"]);
        expect(yield* runChatPilot(shown, consent, controller.signal, ignore)).toEqual({
          attempted: false,
          status: "cancelled",
          answer: "",
        });
        expect(f.stream).not.toHaveBeenCalled();
        expect(yield* chatPilotReceipt).toBeUndefined();
        expect(yield* runChatPilot(shown, consent, signal, ignore)).toEqual({
          attempted: true,
          status: "completed",
          answer: "Fertig",
        });
      }).pipe(Effect.provide(f.layer), Effect.timeout("1 second")),
    );
  });

  it("releases a reservation cancelled during the host's preflight", async () => {
    const controller = new AbortController();
    const dispatched = vi.fn<() => void>();
    const transport: Transport = (_preview, dispatch) =>
      Stream.unwrap(
        Effect.suspend(() => {
          if (controller.signal.aborted) {
            return Effect.as(
              Effect.andThen(dispatch, Effect.sync(dispatched)),
              Stream.make("Fertig"),
            );
          }
          controller.abort();
          return Effect.never;
        }),
      );
    const f = fixture(Stream.empty, true, Effect.succeed("eligible"), transport);
    await Effect.runPromise(
      Effect.gen(function* () {
        const shown = yield* prepareChatPilot(["deadline"]);
        expect(yield* runChatPilot(shown, consent, controller.signal, ignore)).toEqual({
          attempted: false,
          status: "cancelled",
          answer: "",
        });
        expect(yield* chatPilotReceipt).toBeUndefined();
        expect(dispatched).not.toHaveBeenCalled();
        expect(yield* runChatPilot(shown, consent, signal, ignore)).toEqual({
          attempted: true,
          status: "completed",
          answer: "Fertig",
        });
      }).pipe(Effect.provide(f.layer), Effect.timeout("1 second")),
    );
    expect(dispatched).toHaveBeenCalledOnce();
  });

  it("releases a failed host preflight and keeps its receipt empty", async () => {
    let blocked = true;
    const transport: Transport = (_preview, dispatch) =>
      blocked
        ? Stream.fail(chatError("unavailable"))
        : Stream.unwrap(Effect.as(dispatch, Stream.make("Fertig")));
    const f = fixture(Stream.empty, true, Effect.succeed("eligible"), transport);
    await Effect.runPromise(
      Effect.gen(function* () {
        const shown = yield* prepareChatPilot(["deadline"]);
        expect(yield* runChatPilot(shown, consent, signal, ignore)).toEqual({
          attempted: false,
          status: "failed",
          answer: "",
          issue: "unavailable",
        });
        expect(yield* chatPilotReceipt).toBeUndefined();
        blocked = false;
        expect(yield* runChatPilot(shown, consent, signal, ignore)).toMatchObject({
          attempted: true,
        });
      }).pipe(Effect.provide(f.layer)),
    );
  });

  it("refuses a dispatch callback reached after abort in the host startup region", async () => {
    const controller = new AbortController();
    const start = vi.fn<() => void>();
    const transport: Transport = (_preview, dispatch) =>
      Stream.unwrap(
        Effect.uninterruptible(
          Effect.gen(function* () {
            controller.abort();
            yield* dispatch;
            yield* Effect.sync(start);
            return Stream.make("Unexpected");
          }),
        ),
      );
    const f = fixture(Stream.empty, true, Effect.succeed("eligible"), transport);
    await Effect.runPromise(
      Effect.gen(function* () {
        const shown = yield* prepareChatPilot(["response"]);
        expect(yield* runChatPilot(shown, consent, controller.signal, ignore)).toEqual({
          attempted: false,
          status: "cancelled",
          answer: "",
        });
        expect(yield* chatPilotReceipt).toBeUndefined();
      }).pipe(Effect.provide(f.layer), Effect.timeout("1 second")),
    );
    expect(start).not.toHaveBeenCalled();
  });

  it("retains the approved preview and latest partial as cancelled after scope interruption", async () => {
    const f = fixture(Stream.concat(Stream.make("Teil"), Stream.never));
    await Effect.runPromise(
      Effect.gen(function* () {
        const shown = yield* prepareChatPilot(["response"]);
        expect(yield* chatPilotReceipt).toBeUndefined();
        const launch = yield* Effect.forkChild(runChatPilot(shown, consent, signal, ignore));
        yield* Stream.runHead(
          chatPilotReceiptChanges.pipe(Stream.filter((entry) => entry?.answer === "Teil")),
        );
        expect(yield* chatPilotReceipt).toEqual({
          preview: shown,
          status: "running",
          answer: "Teil",
        });
        yield* Fiber.interrupt(launch);
        expect(yield* chatPilotReceipt).toEqual({
          preview: shown,
          status: "cancelled",
          answer: "Teil",
        });
        expect(yield* Effect.flip(runChatPilot(shown, consent, signal, ignore))).toMatchObject({
          reason: "pilot-used",
        });
      }).pipe(Effect.provide(f.layer), Effect.timeout("1 second")),
    );
  });

  it("bounds the displayed response and reports a runtime limit", async () => {
    const f = fixture(Stream.make("x".repeat(CHAT_MAX_ANSWER + 1)));
    const reply = await Effect.runPromise(
      Effect.flatMap(prepareChatPilot(["deadline"]), (shown) =>
        runChatPilot(shown, consent, signal, ignore),
      ).pipe(Effect.provide(f.layer)),
    );
    expect(reply).toEqual({
      attempted: true,
      status: "failed",
      issue: "limit",
      answer: "x".repeat(CHAT_MAX_ANSWER),
    });
  });
});
