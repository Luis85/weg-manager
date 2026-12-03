import { Component, ItemView } from "obsidian";
import type { SurfaceActivity } from "../../../presentation/shell/host";

/** Tracks the view and its own document across tab switches and pop-out migrations. */
export const listenViewActivity = (
  view: ItemView,
  notify: Parameters<SurfaceActivity>[0],
  markUsed: () => void,
  ownerChanged: Parameters<SurfaceActivity>[2],
): (() => void) => {
  const lifetime = view.addChild(new Component());
  lifetime.load();
  const workspace = view.app.workspace;
  const ownerWindow = () => view.contentEl.ownerDocument.defaultView;
  let latest: boolean | undefined;
  const publish = (active: boolean): void => {
    if (latest === active) return;
    latest = active;
    notify(active);
  };
  const refresh = () =>
    publish(
      workspace.getActiveViewOfType(ItemView) === view && view.contentEl.ownerDocument.hasFocus(),
    );
  const tracked = new WeakSet<Window>();
  const watchWindow = (window: Window | null): void => {
    if (window === null || tracked.has(window)) return;
    tracked.add(window);
    lifetime.registerDomEvent(window, "focus", () => {
      if (ownerWindow() === window) refresh();
    });
    lifetime.registerDomEvent(window, "blur", () => {
      if (ownerWindow() === window) publish(false);
    });
  };
  const migrated = (window: Window | null) => {
    watchWindow(window);
    ownerChanged(window);
    refresh();
  };
  // Native capture leaves Vue's event timestamp guard to the actual button handlers.
  lifetime.registerDomEvent(view.contentEl, "pointerdown", markUsed, true);
  lifetime.registerDomEvent(view.contentEl, "click", markUsed, true);
  lifetime.registerEvent(workspace.on("active-leaf-change", refresh));
  const unregisterMigration = view.contentEl.onWindowMigrated?.(migrated);
  if (unregisterMigration !== undefined) lifetime.register(unregisterMigration);
  migrated(ownerWindow());
  return () => view.removeChild(lifetime);
};
