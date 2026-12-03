import { Context, Effect, Layer, Semaphore, Stream, SubscriptionRef } from "effect";
import { DeviceStore } from "./ports";
import { resetWeekHints } from "./week-hints";

const DEVICE_KEY = "area-hints";
const areas = ["week", "capture", "matter"] as const;
export type AreaHintKind = (typeof areas)[number];
export type AreaHintTarget = {
  readonly surface: symbol;
  readonly anchor: symbol;
  readonly area: AreaHintKind;
};

class AreaHints extends Context.Service<
  AreaHints,
  {
    readonly visible: Effect.Effect<AreaHintTarget | undefined>;
    readonly changes: Stream.Stream<AreaHintTarget | undefined>;
    add(target: AreaHintTarget): Effect.Effect<void>;
    remove(target: AreaHintTarget): Effect.Effect<void>;
    setActive(surface: symbol, active: boolean): Effect.Effect<void>;
    dismiss(target: AreaHintTarget): Effect.Effect<void>;
    readonly reset: Effect.Effect<void>;
  }
>()("weg-manager/application/AreaHints") {}

const priority = { week: 0, matter: 1, capture: 2 } satisfies Record<AreaHintKind, number>;

const preferred = (targets: Iterable<AreaHintTarget>, surface: symbol | undefined) => {
  let latest: AreaHintTarget | undefined;
  for (const candidate of targets) {
    if (candidate.surface !== surface) continue;
    if (latest === undefined || priority[candidate.area] >= priority[latest.area])
      latest = candidate;
  }
  return latest;
};

const represents = (candidate: AreaHintTarget | undefined, target: AreaHintTarget) =>
  candidate?.anchor === target.anchor &&
  candidate.surface === target.surface &&
  candidate.area === target.area;

/** Targets belong to open views; only acknowledgements are persisted on the device. */
export const areaHintsLayer = Layer.effect(
  AreaHints,
  Effect.gen(function* () {
    const device = yield* DeviceStore;
    const stored = yield* device.read(DEVICE_KEY);
    let seen = Array.isArray(stored) ? areas.filter((area) => stored.includes(area)) : [];
    let activeSurface: symbol | undefined;
    const targets = new Map<symbol, AreaHintTarget>();
    const current = yield* SubscriptionRef.make<AreaHintTarget | undefined>(undefined);
    const lock = yield* Semaphore.make(1);

    const publish = Effect.gen(function* () {
      const target = preferred(targets.values(), activeSurface);
      // An acknowledged child area still takes precedence while it is open.
      const next = target === undefined || seen.includes(target.area) ? undefined : target;
      if ((yield* SubscriptionRef.get(current)) !== next) yield* SubscriptionRef.set(current, next);
    });

    const change = (update: () => void) =>
      lock.withPermit(Effect.uninterruptible(Effect.andThen(Effect.sync(update), publish)));

    const save = (next: AreaHintKind[]) =>
      Effect.gen(function* () {
        yield* device.write(DEVICE_KEY, next.length === 0 ? undefined : next);
        seen = next;
        yield* publish;
      });

    const dismiss = (target: AreaHintTarget) =>
      lock.withPermit(
        Effect.uninterruptible(
          Effect.gen(function* () {
            if (represents(yield* SubscriptionRef.get(current), target))
              yield* save([...seen, target.area]);
          }),
        ),
      );

    return AreaHints.of({
      visible: SubscriptionRef.get(current),
      changes: SubscriptionRef.changes(current),
      add: (target) =>
        change(() => {
          if (!represents(targets.get(target.anchor), target)) targets.set(target.anchor, target);
        }),
      remove: (target) =>
        change(() => {
          if (represents(targets.get(target.anchor), target)) targets.delete(target.anchor);
        }),
      setActive: (surface, active) =>
        change(() => {
          if (active) activeSurface = surface;
          else if (activeSurface === surface) activeSurface = undefined;
        }),
      dismiss,
      reset: lock.withPermit(Effect.uninterruptible(save([]))),
    });
  }),
);

export const visibleAreaHint = AreaHints.use((hints) => hints.visible);
export const visibleAreaHintChanges = Stream.unwrap(AreaHints.useSync((hints) => hints.changes));
export const addAreaHint = (target: AreaHintTarget) => AreaHints.use((hints) => hints.add(target));
export const removeAreaHint = (target: AreaHintTarget) =>
  AreaHints.use((hints) => hints.remove(target));
export const dismissAreaHint = (target: AreaHintTarget) =>
  AreaHints.use((hints) => hints.dismiss(target));
export const setAreaHintSurfaceActive = (surface: symbol, active: boolean) =>
  AreaHints.use((hints) => hints.setActive(surface, active));
export const resetHints = Effect.uninterruptible(
  Effect.andThen(
    resetWeekHints(),
    AreaHints.use((hints) => hints.reset),
  ),
);
