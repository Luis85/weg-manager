import { assert, describe, it } from "@effect/vitest";
import { Deferred, Effect, Fiber, Stream } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import {
  DeviceStore,
  addAreaHint,
  dismissAreaHint,
  hiddenWeekHints,
  removeAreaHint,
  resetHints,
  setAreaHintSurfaceActive,
  visibleAreaHint,
  visibleAreaHintChanges,
  type AreaHintKind,
  type AreaHintTarget,
  type DeviceValue,
} from "../../../../src/application/shell";
import { testAdapters } from "../../../support/adapters";

const readLocal = (key: string) => DeviceStore.use((store) => store.read(key));

const target = (surface: symbol, area: AreaHintKind): AreaHintTarget => ({
  surface,
  area,
  anchor: Symbol(area),
});

const hintLayer = (device: Readonly<Record<string, DeviceValue>> = {}) =>
  appServicesLayer(testAdapters({ device }).adapters, { language: "de", developmentMode: false });

describe("area hints", () => {
  it.effect(
    "follows the active surface and ignores a late blur or dismissal from the old window",
    () =>
      Effect.gen(function* () {
        const main = Symbol("main");
        const popout = Symbol("pop-out");
        const week = target(main, "week");
        const matter = target(popout, "matter");
        yield* addAreaHint(week);
        yield* addAreaHint(matter);
        assert.isUndefined(yield* visibleAreaHint);
        yield* setAreaHintSurfaceActive(main, true);
        assert.deepStrictEqual(yield* visibleAreaHint, week);

        yield* setAreaHintSurfaceActive(popout, true);
        yield* setAreaHintSurfaceActive(main, false);
        yield* dismissAreaHint(week);
        assert.deepStrictEqual(yield* visibleAreaHint, matter);
        assert.isUndefined(yield* readLocal("area-hints"));

        yield* setAreaHintSurfaceActive(popout, false);
        assert.isUndefined(yield* visibleAreaHint);
        yield* setAreaHintSurfaceActive(main, true);
        assert.deepStrictEqual(yield* visibleAreaHint, week);
      }).pipe(Effect.provide(hintLayer())),
  );

  it.effect(
    "picks the nearest open area and keeps a dismissed nested area ahead of its parent",
    () =>
      Effect.gen(function* () {
        const surface = Symbol();
        const week = target(surface, "week");
        const matter = target(surface, "matter");
        const firstCapture = target(surface, "capture");
        const newCapture = target(surface, "capture");
        yield* setAreaHintSurfaceActive(surface, true);
        for (const candidate of [firstCapture, week, matter, newCapture])
          yield* addAreaHint(candidate);
        assert.deepStrictEqual(yield* visibleAreaHint, newCapture);

        yield* dismissAreaHint(firstCapture);
        assert.isUndefined(yield* readLocal("area-hints"));
        yield* dismissAreaHint(newCapture);
        assert.deepStrictEqual(yield* readLocal("area-hints"), ["capture"]);
        assert.isUndefined(yield* visibleAreaHint);
        yield* removeAreaHint(newCapture);
        assert.isUndefined(yield* visibleAreaHint);
        yield* removeAreaHint(firstCapture);
        assert.deepStrictEqual(yield* visibleAreaHint, matter);
        yield* removeAreaHint(matter);
        assert.deepStrictEqual(yield* visibleAreaHint, week);
      }).pipe(Effect.provide(hintLayer())),
  );

  it.effect(
    "keeps previous weekly dismissals and clears both groups through the shared reset",
    () =>
      Effect.gen(function* () {
        const surface = Symbol();
        const week = target(surface, "week");
        const matter = target(surface, "matter");
        yield* setAreaHintSurfaceActive(surface, true);
        yield* addAreaHint(week);
        assert.isUndefined(yield* visibleAreaHint);
        yield* addAreaHint(matter);
        yield* dismissAreaHint(matter);
        assert.deepStrictEqual(yield* readLocal("area-hints"), ["week", "matter"]);
        assert.deepStrictEqual(yield* hiddenWeekHints, ["intake"]);

        yield* removeAreaHint(matter);
        yield* removeAreaHint(week);
        yield* resetHints;
        assert.isUndefined(yield* readLocal("area-hints"));
        assert.isUndefined(yield* readLocal("week-hints"));
        assert.deepStrictEqual(yield* hiddenWeekHints, []);
        assert.isUndefined(yield* visibleAreaHint);
        yield* addAreaHint(week);
        assert.deepStrictEqual(yield* visibleAreaHint, week);
      }).pipe(
        Effect.provide(
          hintLayer({
            "area-hints": ["week", "obsolete", "week"],
            "week-hints": ["intake"],
          }),
        ),
      ),
  );

  it.effect("publishes only visible changes, including dismissal", () =>
    Effect.gen(function* () {
      const surface = Symbol();
      const week = target(surface, "week");
      const subscribed = yield* Deferred.make<void>();
      const updates = yield* Effect.forkChild(
        visibleAreaHintChanges.pipe(
          Stream.tap(() => Deferred.succeed(subscribed, undefined)),
          Stream.take(3),
          Stream.runCollect,
        ),
      );
      yield* Deferred.await(subscribed);
      yield* addAreaHint(week);
      yield* setAreaHintSurfaceActive(surface, true);
      yield* setAreaHintSurfaceActive(Symbol("background"), false);
      yield* addAreaHint({ ...week });
      yield* dismissAreaHint(week);
      assert.deepStrictEqual(yield* Fiber.join(updates), [undefined, week, undefined]);
    }).pipe(Effect.provide(hintLayer())),
  );
});
