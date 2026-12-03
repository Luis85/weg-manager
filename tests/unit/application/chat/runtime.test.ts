import { Deferred, Effect, Fiber, Layer, Stream } from "effect";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import { prepareChatPrompt } from "../../../../src/application/chat/context";
import { chatError } from "../../../../src/application/chat/errors";
import { ChatRuntime, chatRuntimeStatus, runChat } from "../../../../src/application/chat/runtime";
import type { ChatPreview } from "../../../../src/application/chat/types";
import { CHAT_MAX_ANSWER } from "../../../../src/domain/chat";
import { testAdapters } from "../../../support/adapters";

vi.mock("../../../../src/application/chat/context", () => ({
  prepareChatPrompt: vi.fn<typeof prepareChatPrompt>(),
}));

const preview: ChatPreview = {
  communityId: "community-fixture",
  communityName: "Beispielgemeinschaft",
  prompt: "Gib einen neutralen Vorschlag.",
  context: [
    { id: "matter-fixture", kind: "matter", title: "Testfall", text: "Ein Termin ist offen." },
  ],
  history: [],
  basis: "approved-basis",
};

const fixture = (answers: ReturnType<ChatRuntime["Service"]["stream"]>, ready = true) => {
  const stream = vi.fn<ChatRuntime["Service"]["stream"]>(() => answers);
  const { adapters } = testAdapters();
  const status = ready ? "subscription" : "unavailable";
  const layer = appServicesLayer(
    {
      ...adapters,
      chatRuntime: Layer.succeed(ChatRuntime, {
        status: Effect.succeed<"subscription" | "unavailable">(status),
        stream,
      }),
    },
    { language: "de", developmentMode: false },
  );
  return { stream, layer };
};

beforeEach(() => {
  vi.mocked(prepareChatPrompt).mockReturnValue(Effect.succeed(preview));
});

describe("chat runtime boundary", () => {
  it("streams only the reviewed request and returns the complete answer", async () => {
    const f = fixture(Stream.make("Vorschlag", " zur Frist"));
    const seen: string[] = [];
    const result = await Effect.runPromise(
      runChat(preview, new AbortController().signal, (part) => seen.push(part)).pipe(
        Effect.provide(f.layer),
      ),
    );
    expect(seen).toEqual(["Vorschlag", "Vorschlag zur Frist"]);
    expect(f.stream).toHaveBeenCalledExactlyOnceWith({
      communityName: preview.communityName,
      prompt: preview.prompt,
      context: preview.context,
      history: [],
    });
    expect(result).toMatchObject({
      status: "completed",
      contextIds: ["matter-fixture"],
      answer: "Vorschlag zur Frist",
    });
  });

  it("refuses a stale or edited approval before invoking the runtime", async () => {
    const f = fixture(Stream.make("Unexpected"));
    vi.mocked(prepareChatPrompt).mockReturnValue(Effect.succeed({ ...preview, basis: "new" }));
    const result = Effect.flip(
      runChat(preview, new AbortController().signal, () => undefined).pipe(Effect.provide(f.layer)),
    );
    await expect(Effect.runPromise(result)).resolves.toMatchObject({ reason: "stale" });
    expect(f.stream).not.toHaveBeenCalled();
  });

  it("reports an unavailable runtime and honours an already cancelled request", async () => {
    const f = fixture(Stream.make("Unexpected"), false);
    await expect(Effect.runPromise(chatRuntimeStatus.pipe(Effect.provide(f.layer)))).resolves.toBe(
      "unavailable",
    );
    const signal = AbortSignal.abort();
    const cancelled = await Effect.runPromise(
      runChat(preview, signal, () => undefined).pipe(Effect.provide(f.layer)),
    );
    expect(cancelled).toMatchObject({ status: "cancelled", answer: "" });
    const unavailable = Effect.flip(
      runChat(preview, new AbortController().signal, () => undefined).pipe(Effect.provide(f.layer)),
    );
    await expect(Effect.runPromise(unavailable)).resolves.toMatchObject({ reason: "unavailable" });
    expect(f.stream).not.toHaveBeenCalled();
  });

  it("preserves partial output on cancellation and interrupts the stream", async () => {
    const controller = new AbortController();
    const cleanup = vi.fn<() => void>();
    const chunks = Stream.concat(Stream.make("Erster Absatz"), Stream.never).pipe(
      Stream.ensuring(Effect.sync(cleanup)),
    );
    const f = fixture(chunks);
    const result = await Effect.runPromise(
      runChat(preview, controller.signal, () => controller.abort()).pipe(Effect.provide(f.layer)),
    );
    expect(result).toMatchObject({ status: "cancelled", answer: "Erster Absatz" });
    expect(cleanup).toHaveBeenCalledOnce();
  });

  it("cancels a suspended review before asking the runtime to start", async () => {
    const controller = new AbortController();
    vi.mocked(prepareChatPrompt).mockReturnValue(
      Effect.andThen(
        Effect.sync(() => controller.abort()),
        Effect.never,
      ),
    );
    const f = fixture(Stream.make("Unexpected"));
    const result = await Effect.runPromise(
      runChat(preview, controller.signal, () => undefined).pipe(
        Effect.provide(f.layer),
        Effect.timeout("250 millis"),
      ),
    );
    expect(result).toMatchObject({ status: "cancelled", answer: "" });
    expect(f.stream).not.toHaveBeenCalled();
  });

  it("records the partial answer when the runtime reports a limit", async () => {
    const f = fixture(Stream.concat(Stream.make("Teil"), Stream.fail(chatError("limit"))));
    const result = await Effect.runPromise(
      runChat(preview, new AbortController().signal, () => undefined).pipe(Effect.provide(f.layer)),
    );
    expect(result).toMatchObject({ status: "failed", issue: "limit", answer: "Teil" });
  });

  it("sends the displayed past messages without local metadata", async () => {
    const shown = {
      ...preview,
      history: [
        {
          communityId: preview.communityId,
          prompt: "Frühere Frage",
          answer: "Frühere Antwort",
          contextIds: ["past-fixture"],
          stamp: "2026-12-03T08:30:00Z",
          status: "completed" as const,
        },
      ],
    };
    vi.mocked(prepareChatPrompt).mockReturnValue(Effect.succeed(shown));
    const f = fixture(Stream.make("Folgeantwort"));
    await Effect.runPromise(
      runChat(shown, new AbortController().signal, () => undefined).pipe(Effect.provide(f.layer)),
    );
    expect(f.stream.mock.calls[0]?.[0].history).toEqual([
      { prompt: "Frühere Frage", answer: "Frühere Antwort" },
    ]);
  });

  it("stops an oversized response and retains the bounded text", async () => {
    const f = fixture(Stream.make("x".repeat(CHAT_MAX_ANSWER + 1)));
    const result = await Effect.runPromise(
      runChat(preview, new AbortController().signal, () => undefined).pipe(Effect.provide(f.layer)),
    );
    expect(result).toMatchObject({ status: "failed", issue: "limit" });
    expect(result.answer).toHaveLength(CHAT_MAX_ANSWER);
  });

  it("rejects a second view's command while the vault already has a running turn", async () => {
    const release = await Effect.runPromise(Deferred.make<string>());
    const began = await Effect.runPromise(Deferred.make<void>());
    const f = fixture(
      Stream.fromEffect(
        Effect.flatMap(Deferred.succeed(began, undefined), () => Deferred.await(release)),
      ),
    );
    await Effect.runPromise(
      Effect.gen(function* () {
        const current = yield* Effect.forkChild(
          runChat(preview, new AbortController().signal, () => undefined),
        );
        yield* Deferred.await(began);
        const other = yield* Effect.flip(
          runChat(preview, new AbortController().signal, () => undefined),
        );
        expect(other).toMatchObject({ reason: "busy" });
        yield* Deferred.succeed(release, "Bereit");
        yield* Fiber.join(current);
      }).pipe(Effect.provide(f.layer)),
    );
    expect(f.stream).toHaveBeenCalledOnce();
  });
});
