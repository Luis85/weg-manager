import { Cause, Context, Effect, Equal, Layer, Ref, Stream, SubscriptionRef } from "effect";
import { Messages } from "../shell";
import { chatError, type ChatError } from "./errors";
import { cancellation, readAnswer } from "./stream-answer";
import type { ChatIssue, ChatTurn } from "./types";

export type ChatPilotExcerpt = "deadline" | "response";
export type ChatPilotPreview = {
  readonly prompt: string;
  readonly context: readonly { readonly id: ChatPilotExcerpt; readonly text: string }[];
};
export type ChatPilotReadiness = "eligible" | "blocked";
export type ChatPilotReceipt = {
  readonly preview: ChatPilotPreview;
  readonly status: "running" | ChatTurn["status"];
  readonly answer: string;
  readonly issue?: ChatIssue;
};

type Consent = {
  readonly personalPlan: boolean;
  readonly creditsOff: boolean;
  readonly isolatedEnvironment: boolean;
  readonly requestApproved: boolean;
};

/** Host eligibility concerns the test environment. The operator checks account billing directly. */
export class ChatPilotHost extends Context.Service<
  ChatPilotHost,
  {
    readonly available: boolean;
    readonly inspect: Effect.Effect<ChatPilotReadiness>;
    stream(
      preview: ChatPilotPreview,
      dispatch: Effect.Effect<void>,
    ): Stream.Stream<string, ChatError>;
  }
>()("weg-manager/application/ChatPilotHost") {}

export const offlineChatPilotHost = Layer.succeed(ChatPilotHost, {
  available: false,
  inspect: Effect.succeed<ChatPilotReadiness>("blocked"),
  stream: () => Stream.fail(chatError("unavailable")),
});

type Attempt =
  { readonly kind: "free" } | { readonly kind: "reserved" | "used"; readonly token: symbol };
type PilotState = {
  readonly host: ChatPilotHost["Service"];
  readonly attempt: Ref.Ref<Attempt>;
  readonly receipt: SubscriptionRef.SubscriptionRef<ChatPilotReceipt | undefined>;
};
const free: Attempt = { kind: "free" };

class ActiveChatPilot extends Context.Service<ActiveChatPilot, PilotState>()(
  "weg-manager/application/ActiveChatPilot",
) {}

export const chatPilotLayer = Layer.effect(
  ActiveChatPilot,
  Effect.gen(function* () {
    return {
      host: yield* ChatPilotHost,
      attempt: yield* Ref.make<Attempt>(free),
      receipt: yield* SubscriptionRef.make<ChatPilotReceipt | undefined>(undefined),
    };
  }),
);

export const chatPilotAvailable = ActiveChatPilot.use(({ host }) => Effect.succeed(host.available));

export const inspectChatPilot = ActiveChatPilot.use(({ host }) =>
  host.available ? host.inspect : Effect.succeed<ChatPilotReadiness>("blocked"),
);

export const chatPilotReceipt = ActiveChatPilot.use(({ receipt }) => SubscriptionRef.get(receipt));
export const chatPilotReceiptChanges = Stream.unwrap(
  ActiveChatPilot.useSync(({ receipt }) => SubscriptionRef.changes(receipt)),
);

const validSelection = (selected: readonly ChatPilotExcerpt[]) =>
  selected.length > 0 &&
  selected.length <= 2 &&
  new Set(selected).size === selected.length &&
  selected.every((id) => id === "deadline" || id === "response");

export const prepareChatPilot = (selected: readonly ChatPilotExcerpt[]) =>
  Effect.gen(function* () {
    if (!validSelection(selected)) return yield* Effect.fail(chatError("input"));
    const { samplePrompt, samples } = (yield* Messages).chat.pilot;
    return {
      prompt: samplePrompt,
      context: selected.map((id) => ({ id, text: samples[id].text })),
    } satisfies ChatPilotPreview;
  });

const approved = ({ personalPlan, creditsOff, isolatedEnvironment, requestApproved }: Consent) =>
  personalPlan === true &&
  creditsOff === true &&
  isolatedEnvironment === true &&
  requestApproved === true;

const cancelled = { attempted: false, status: "cancelled", answer: "" } as const;
const blocked = { attempted: false, status: "failed", answer: "", issue: "unavailable" } as const;

const reserveAttempt = ({ attempt }: PilotState, token: symbol) =>
  Ref.modify(attempt, (state) =>
    state.kind === "free"
      ? [state.kind, { kind: "reserved" as const, token }]
      : [state.kind, state],
  ).pipe(
    Effect.flatMap((previous) =>
      previous === "free"
        ? Effect.void
        : Effect.fail(chatError(previous === "used" ? "pilot-used" : "busy")),
    ),
  );

const closeAttempt = ({ attempt, receipt }: PilotState, token: symbol) =>
  Effect.gen(function* () {
    const previous = yield* Ref.getAndUpdate(attempt, (current) =>
      current.kind === "reserved" && current.token === token ? free : current,
    );
    if (previous.kind === "used" && previous.token === token) {
      yield* SubscriptionRef.update(receipt, (current) =>
        current?.status === "running" ? { ...current, status: "cancelled" as const } : current,
      );
    }
  });

const claimDispatch = (
  { attempt, receipt }: PilotState,
  token: symbol,
  preview: ChatPilotPreview,
  signal: AbortSignal,
) =>
  Effect.uninterruptible(
    Effect.gen(function* () {
      if (signal.aborted) return yield* Effect.interrupt;
      const claimed = yield* Ref.modify(attempt, (current) =>
        current.kind === "reserved" && current.token === token
          ? [true, { kind: "used" as const, token }]
          : [false, current],
      );
      if (!claimed) return yield* Effect.interrupt;
      yield* SubscriptionRef.set(receipt, { preview, status: "running", answer: "" });
    }),
  );

type Answer = Effect.Success<ReturnType<typeof readAnswer>>;

const finishAttempt = (
  { attempt, receipt }: PilotState,
  token: symbol,
  preview: ChatPilotPreview,
  outcome: Answer,
) =>
  Effect.gen(function* () {
    const current = yield* Ref.get(attempt);
    if (current.kind === "used" && current.token === token) {
      yield* SubscriptionRef.set(receipt, { preview, ...outcome });
      return { attempted: true, ...outcome };
    }
    if (outcome.status === "cancelled") return cancelled;
    return outcome.status === "failed" ? { ...outcome, attempted: false, answer: "" } : blocked;
  });

const streamAttempt = (
  state: PilotState,
  token: symbol,
  preview: ChatPilotPreview,
  signal: AbortSignal,
  onDelta: (answer: string) => void,
) =>
  readAnswer(
    state.host.stream(preview, claimDispatch(state, token, preview, signal)),
    signal,
    (answer) =>
      SubscriptionRef.update(state.receipt, (current) =>
        current?.status === "running" ? { ...current, answer } : current,
      ).pipe(Effect.andThen(Effect.sync(() => onDelta(answer)))),
  ).pipe(
    Effect.catchCauseIf(
      (cause) => signal.aborted && Cause.hasInterruptsOnly(cause),
      () =>
        SubscriptionRef.get(state.receipt).pipe(
          Effect.map((current) => ({
            status: "cancelled" as const,
            answer: current?.answer ?? "",
          })),
        ),
    ),
    Effect.flatMap((outcome) => finishAttempt(state, token, preview, outcome)),
  );

/** Reserves the pilot until the host finishes preflight and starts the approved request. */
export const runChatPilot = (
  shown: ChatPilotPreview,
  consent: Consent,
  signal: AbortSignal,
  onDelta: (answer: string) => void,
) =>
  ActiveChatPilot.use((state) =>
    Effect.gen(function* () {
      if (signal.aborted) return cancelled;
      if (!state.host.available) return blocked;
      if (!approved(consent)) return yield* Effect.fail(chatError("pilot-approval"));
      if ((yield* Ref.get(state.attempt)).kind === "used")
        return yield* Effect.fail(chatError("pilot-used"));
      const current = yield* prepareChatPilot(shown.context.map(({ id }) => id)).pipe(
        Effect.filterOrFail(
          (preview) => Equal.equals(shown, preview),
          () => chatError("stale"),
        ),
      );
      const readiness = yield* Effect.raceFirst(state.host.inspect, cancellation(signal));
      if (readiness === "cancelled" || signal.aborted) return cancelled;
      if (readiness !== "eligible") return blocked;
      const token = Symbol();
      return yield* Effect.acquireUseRelease(
        reserveAttempt(state, token),
        () => streamAttempt(state, token, current, signal, onDelta),
        () => closeAttempt(state, token),
      );
    }),
  );
