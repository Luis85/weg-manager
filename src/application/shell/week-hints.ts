import { Context, Effect, Layer, Semaphore, Stream, SubscriptionRef } from "effect";
import { DeviceStore } from "./ports";

const DEVICE_KEY = "week-hints";
const steps = ["intake", "follow-up", "decisions", "send", "handoff"] as const;
export type WeekHintStep = (typeof steps)[number];
type Hidden = readonly WeekHintStep[];

class WeekHints extends Context.Service<
  WeekHints,
  {
    readonly hidden: Effect.Effect<Hidden>;
    readonly changes: Stream.Stream<Hidden>;
    hide(step: WeekHintStep): Effect.Effect<void>;
    readonly hideAll: Effect.Effect<void>;
    readonly reset: Effect.Effect<void>;
  }
>()("weg-manager/application/WeekHints") {}

/** Remembers dismissals on this device and shares them across open surfaces. */
export const weekHintsLayer = Layer.effect(
  WeekHints,
  Effect.gen(function* () {
    const device = yield* DeviceStore;
    const stored = yield* device.read(DEVICE_KEY);
    const current = yield* SubscriptionRef.make<Hidden>(
      Array.isArray(stored) ? steps.filter((step) => stored.includes(step)) : [],
    );
    const lock = yield* Semaphore.make(1);
    const save = (next: Hidden) =>
      Effect.uninterruptible(
        Effect.andThen(
          device.write(DEVICE_KEY, next.length === 0 ? undefined : next),
          SubscriptionRef.set(current, next),
        ),
      );
    const hide = (step: WeekHintStep) =>
      lock.withPermit(
        Effect.flatMap(SubscriptionRef.get(current), (hidden) =>
          hidden.includes(step) ? Effect.void : save([...hidden, step]),
        ),
      );
    return WeekHints.of({
      hidden: SubscriptionRef.get(current),
      changes: SubscriptionRef.changes(current),
      hide,
      hideAll: lock.withPermit(save(steps)),
      reset: lock.withPermit(save([])),
    });
  }),
);

export const hiddenWeekHints = WeekHints.use((hints) => hints.hidden);
export const hiddenWeekHintsChanges = Stream.unwrap(WeekHints.useSync((hints) => hints.changes));
export const hideWeekHint = (step: WeekHintStep) => WeekHints.use((hints) => hints.hide(step));
export const hideAllWeekHints = () => WeekHints.use((hints) => hints.hideAll);
export const resetWeekHints = () => WeekHints.use((hints) => hints.reset);
