import { flushPromises } from "@vue/test-utils";
import { Window as HappyWindow } from "happy-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { appSurface } from "../../../../src/presentation/app-surface";
import { SCOPE_CLASS } from "../../../../src/presentation/shell/scope";
import { testRuntime } from "../../../support/runtime";
import { eventually } from "../../../support/wait";
import { preloadSurface } from "../../../support/preload";
import { asDoubleView, asObsidianLeaf, viewOf } from "../../../support/obsidian/real";

vi.mock("obsidian", () => import("@test/obsidian"));

const { App, createTestPlugin, WorkspaceLeaf } = await import("@test/obsidian");
const { default: WegManagerPlugin } = await import("../../../../src/main");
const { bootstrap, SHELL_VIEW_TYPE } = await import("../../../../src/bootstrap");
const { ShellView } = await import("../../../../src/infrastructure/obsidian/shell/shell-view");
await preloadSurface();

const settle = async () => {
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await flushPromises();
};

const loaded = async () => {
  const created = createTestPlugin(WegManagerPlugin, { data: { rootFolder: "Beirat" } });
  await created.registry.load();
  return created;
};

const noop = (): void => undefined;
const makeViewport = (height: number, offsetTop: number) =>
  Object.assign(new EventTarget(), { height, offsetTop, scale: 1 });
/** A leaf of a fresh workspace, typed as the real one `ShellView` expects. */
const newLeaf = () => asObsidianLeaf(new App().workspace.getLeaf(true));

/** A surface module whose loading the test finishes by hand, counting the mounts it performs. */
const deferredSurface = () => {
  let resolve: () => void = noop;
  const ready = new Promise<void>((done) => {
    resolve = done;
  });
  const surface = {
    mounted: 0,
    resolve: () => resolve(),
    load: async () => {
      await ready;
      return {
        mountSurface: () => {
          surface.mounted += 1;
          return () => undefined;
        },
      };
    },
  };
  return surface;
};

const shellLeaves = (app: { workspace: { getLeavesOfType(type: string): unknown[] } }) =>
  app.workspace.getLeavesOfType(SHELL_VIEW_TYPE);

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe("ShellView", () => {
  it("describes itself to the workspace", async () => {
    const { app, plugin, registry } = await loaded();
    await registry.runCommand("open-view");
    const view = app.workspace.getLeavesOfType(SHELL_VIEW_TYPE)[0]?.view;
    expect(view?.getViewType()).toBe(SHELL_VIEW_TYPE);
    expect(view?.getDisplayText()).toBe("WEG Manager");
    expect(view?.getIcon()).toBe("layout-dashboard");
    plugin.unload();
  });

  it("mounts the surface once on open and releases it on close", async () => {
    const { app, plugin, registry } = await loaded();
    await registry.runCommand("open-view");
    await settle();
    const leaf = app.workspace.getLeavesOfType(SHELL_VIEW_TYPE)[0];
    const view = leaf?.view as InstanceType<typeof ShellView> | undefined;
    expect(view?.contentEl.classList.contains(SCOPE_CLASS)).toBe(true);
    await eventually(() =>
      expect(view?.contentEl.querySelector("[data-testid=setup-screen]")).not.toBeNull(),
    );
    const children = view?.contentEl.children.length;
    await view?.onOpen();
    expect(view?.contentEl.children.length).toBe(children);
    leaf?.detach();
    expect(view?.contentEl.children).toHaveLength(0);
    expect(view?.contentEl.classList.contains(SCOPE_CLASS)).toBe(false);
    await view?.onClose();
    plugin.unload();
  });

  it("reveals the existing leaf instead of opening a second one", async () => {
    const { app, plugin, registry } = await loaded();
    await registry.runCommand("open-view");
    await registry.runCommand("open-view");
    expect(shellLeaves(app)).toHaveLength(1);
    expect(app.workspace.revealed).toHaveLength(2);
    expect(app.workspace.revealed[0]).toBe(app.workspace.revealed[1]);
    plugin.unload();
  });

  it("opens from the ribbon icon", async () => {
    const { app, plugin, registry } = await loaded();
    registry.ribbonIcons[0]?.el.click();
    await eventually(() => {
      const views = app.workspace.getLeavesOfType(SHELL_VIEW_TYPE);
      expect(views).toHaveLength(1);
      expect(views[0]?.getViewState().state?.route).toEqual({ name: "setup" });
    });
    plugin.unload();
  });

  it("closes every open view before the runtime is disposed", async () => {
    const { plugin, app } = createTestPlugin(WegManagerPlugin);
    const handle = await bootstrap(plugin);
    const first = app.workspace.getLeaf(true);
    const second = WorkspaceLeaf.openIn(
      app.workspace,
      document.implementation.createHTMLDocument(),
    );
    await first.setViewState({ type: SHELL_VIEW_TYPE });
    await second.setViewState({ type: SHELL_VIEW_TYPE });
    await settle();
    const contents = [first, second].map(
      (leaf) => viewOf<InstanceType<typeof ShellView>>(leaf).contentEl,
    );
    const atDispose: number[] = [];
    const dispose = handle.runtime.dispose.bind(handle.runtime);
    vi.spyOn(handle.runtime, "dispose").mockImplementation(() => {
      atDispose.push(...contents.map((el) => el.children.length));
      return dispose();
    });
    await handle.dispose();
    expect(atDispose).toEqual([0, 0]);
    plugin.unload();
  });

  it("empties the content element before it mounts", async () => {
    const { runtime } = testRuntime({ store: { initial: { rootFolder: "Beirat" } } });
    const view = new ShellView(newLeaf(), runtime, new Set(), appSurface);
    view.contentEl.append(document.createElement("p"));
    await view.onOpen();
    expect(view.contentEl.querySelector("p")).toBeNull();
    await eventually(() => expect(view.contentEl.textContent).toContain("Beirat/Gemeinschaften"));
    await view.onClose();
    await runtime.dispose();
  });

  it("mounts once the surface module has loaded", async () => {
    const { runtime } = testRuntime();
    const surface = deferredSurface();
    const surfaces = new Set<() => void>();
    const view = new ShellView(newLeaf(), runtime, surfaces, appSurface, surface.load);
    const opening = view.onOpen();
    expect(surfaces.size).toBe(1);
    surface.resolve();
    await opening;
    expect(surface.mounted).toBe(1);
    await view.onClose();
    expect(surfaces.size).toBe(0);
    await runtime.dispose();
  });

  it("reports the active tab and window to the surface and unsubscribes on close", async () => {
    const app = new App();
    const leaf = app.workspace.getLeaf(true);
    const { runtime } = testRuntime();
    const seen: boolean[] = [];
    const markUsed = vi.fn<() => void>();
    const focused = vi.spyOn(document, "hasFocus").mockReturnValue(true);
    const unregisterMigration = vi.fn<() => void>();
    const migration: { notify?: (owner: Window) => void } = {};
    const popup = new EventTarget() as unknown as Window;
    const popupDocument = document.implementation.createHTMLDocument();
    Object.defineProperty(popupDocument, "defaultView", { value: popup });
    vi.spyOn(popupDocument, "hasFocus").mockReturnValue(true);
    const view = new ShellView(asObsidianLeaf(leaf), runtime, new Set(), appSurface, async () => ({
      mountSurface: (_root, _runtime, { activity }) =>
        activity?.((active) => seen.push(active), markUsed, noop) ?? noop,
    }));
    Object.defineProperty(view.contentEl, "onWindowMigrated", {
      value: (listener: (owner: Window) => void) => {
        migration.notify = listener;
        return unregisterMigration;
      },
    });
    leaf.view = asDoubleView(view);
    view.load();
    await view.onOpen();
    expect(seen).toEqual([true]);
    view.contentEl.dispatchEvent(new Event("click"));
    expect(markUsed).toHaveBeenCalledOnce();

    const other = app.workspace.getLeaf("split");
    app.workspace.trigger("active-leaf-change", other);
    app.workspace.setActiveLeaf(leaf);
    app.workspace.trigger("active-leaf-change", leaf);
    expect(seen).toEqual([true, false, true]);

    focused.mockReturnValue(false);
    window.dispatchEvent(new Event("blur"));
    focused.mockReturnValue(true);
    window.dispatchEvent(new Event("focus"));
    expect(seen).toEqual([true, false, true, false, true]);

    popupDocument.adoptNode(view.contentEl);
    expect(migration.notify).toBeDefined();
    migration.notify?.(popup);
    window.dispatchEvent(new Event("blur"));
    expect(seen).toEqual([true, false, true, false, true]);
    popup.dispatchEvent(new Event("blur"));
    popup.dispatchEvent(new Event("focus"));
    expect(seen).toEqual([true, false, true, false, true, false, true]);

    await view.onClose();
    expect(app.workspace.listenerCount("active-leaf-change")).toBe(0);
    expect(unregisterMigration).toHaveBeenCalledOnce();
    view.contentEl.dispatchEvent(new Event("click"));
    expect(markUsed).toHaveBeenCalledOnce();
    popup.dispatchEvent(new Event("blur"));
    expect(seen).toEqual([true, false, true, false, true, false, true]);
    view.unload();
    await runtime.dispose();
  });

  it("moves an open sheet's keyboard viewport listeners with the view", async () => {
    const first = makeViewport(300, 24);
    vi.stubGlobal("visualViewport", first);
    const popup = new HappyWindow({ height: 600 });
    const second = makeViewport(280, 46);
    Object.defineProperty(popup, "visualViewport", { value: second });
    const stopFirst = vi.spyOn(first, "removeEventListener");
    const stopSecond = vi.spyOn(second, "removeEventListener");
    const { runtime, vaultReady } = testRuntime();
    const view = new ShellView(newLeaf(), runtime, new Set(), appSurface);
    const migration: { notify?: (owner: Window) => void } = {};
    Object.defineProperty(view.contentEl, "onWindowMigrated", {
      value: (listener: (owner: Window) => void) => {
        migration.notify = listener;
        return noop;
      },
    });
    view.load();
    document.body.append(view.contentEl);

    try {
      await view.onOpen();
      await vaultReady();
      const add = () => view.contentEl.querySelector<HTMLElement>("[data-testid=community-add]");
      await eventually(() => expect(add()).not.toBeNull());
      add()?.click();
      const dialog = () => view.contentEl.querySelector<HTMLElement>("[role=dialog]");
      await eventually(() => expect(dialog()?.style.top).toBe("24px"));

      (popup.document as unknown as Document).body.append(view.contentEl);
      migration.notify?.(popup as unknown as Window);
      await eventually(() => expect(dialog()?.style.top).toBe("46px"));
      expect(stopFirst.mock.calls.map(([event]) => event)).toEqual(["resize", "scroll"]);
      first.offsetTop = 90;
      first.dispatchEvent(new Event("scroll"));
      await settle();
      expect(dialog()?.style.top).toBe("46px");
      second.offsetTop = 54;
      second.dispatchEvent(new Event("scroll"));
      await eventually(() => expect(dialog()?.style.top).toBe("54px"));

      await view.onClose();
      expect(stopSecond.mock.calls.map(([event]) => event)).toEqual(["resize", "scroll"]);
    } finally {
      await view.onClose();
      view.unload();
      await runtime.dispose();
      await popup.happyDOM.close();
      vi.unstubAllGlobals();
    }
  });

  it("does not mount when it closes while the surface is still loading", async () => {
    const { runtime } = testRuntime();
    const surface = deferredSurface();
    const surfaces = new Set<() => void>();
    const view = new ShellView(newLeaf(), runtime, surfaces, appSurface, surface.load);
    const opening = view.onOpen();
    await view.onClose();
    surface.resolve();
    await opening;
    expect(surface.mounted).toBe(0);
    expect(surfaces.size).toBe(0);
    await runtime.dispose();
  });

  it("does not mount when bootstrap releases its surfaces while the surface is loading", async () => {
    const { runtime } = testRuntime();
    const surface = deferredSurface();
    const surfaces = new Set<() => void>();
    const view = new ShellView(newLeaf(), runtime, surfaces, appSurface, surface.load);
    const opening = view.onOpen();
    for (const close of surfaces) close();
    surface.resolve();
    await opening;
    expect(surface.mounted).toBe(0);
    await view.onClose();
    await runtime.dispose();
  });

  it("leaves nothing behind when the plugin unloads with a view open", async () => {
    const { app, plugin, registry } = await loaded();
    await registry.runCommand("open-view");
    await settle();
    plugin.unload();
    await settle();
    expect(shellLeaves(app)).toHaveLength(0);
    expect(document.body.children).toHaveLength(0);
  });
});
