import { Exit } from "effect";
import type { App } from "vue";
import type { AppRuntime } from "../../../application/app-services";
import { setAreaHintSurfaceActive } from "../../../application/shell";
import { areaHintSurfaceKey } from "../area-hint-surface";
import type { SurfaceActivity } from "../surface-activity";
import { reportCause } from "./use-runtime";

// A restored tab alone never starts a hint. This lasts for one Obsidian plugin session.
const usedRuntimes = new WeakSet<AppRuntime>();

export const provideAreaHintActivity = (
  app: App,
  runtime: AppRuntime,
  activity: SurfaceActivity | undefined,
  ownerChanged: Parameters<SurfaceActivity>[2],
): (() => void) => {
  const surface = Symbol();
  const update = (active: boolean): void => {
    void runtime.runPromiseExit(setAreaHintSurfaceActive(surface, active)).then(
      (exit) => (Exit.isFailure(exit) ? reportCause(runtime, exit.cause) : undefined),
      () => undefined,
    );
  };
  let activeTab = activity === undefined;
  const markUsed = (): void => {
    if (!activeTab || usedRuntimes.has(runtime)) return;
    usedRuntimes.add(runtime);
    update(true);
  };
  app.provide(areaHintSurfaceKey, { id: surface, markUsed });
  const stop = activity?.(
    (active) => {
      activeTab = active;
      update(active && usedRuntimes.has(runtime));
    },
    markUsed,
    ownerChanged,
  );
  if (activity === undefined) {
    usedRuntimes.add(runtime);
    update(true);
  }
  return () => {
    stop?.();
    update(false);
  };
};
