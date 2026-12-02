import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { appSurface } from "../../src/presentation/app-surface";
import { preloadSurface } from "../support/preload";
import { eventually } from "../support/wait";

vi.mock("obsidian", () => import("@test/obsidian"));

const { App, createTestPlugin, recordedNotices } = await import("@test/obsidian");
const { default: WegManagerPlugin } = await import("../../src/main");
const { SHELL_VIEW_TYPE } = await import("../../src/bootstrap");
const { openSetupTab } = await import("../../src/infrastructure/obsidian/shell/open-route");
await Promise.all([
  preloadSurface(),
  appSurface.screen({ name: "setup" })?.(),
  appSurface.screen({ name: "overview" })?.(),
]);

const setup = { name: "setup" };
const overview = { name: "overview" };
const settings = { name: "settings", section: "communities" };
const setupPath = "WEG Manager/Gemeinschaften/Test.md";
const community = [
  "---",
  "schema: weg-manager.community/v1",
  "id: community-00000000-0000-4000-8000-000000000001",
  "name: Testgemeinschaft",
  "short_code: TG",
  "kind: WEG",
  "color: teal",
  "unit_label: Einheiten",
  "---",
  "",
].join("\n");

const leaves = (app: InstanceType<typeof App>) => app.workspace.getLeavesOfType(SHELL_VIEW_TYPE);
const routes = (app: InstanceType<typeof App>) =>
  leaves(app).map((leaf) => leaf.getViewState().state?.route);
const addRoute = (app: InstanceType<typeof App>, route: { name: string; section?: string }) =>
  app.workspace.getLeaf(true).setViewState({ type: SHELL_VIEW_TYPE, state: { route } });
const setupName = () => document.querySelector<HTMLInputElement>("[data-testid=setup-field-name]");

const plugins: InstanceType<typeof WegManagerPlugin>[] = [];
const load = async (app = new App()) => {
  const loaded = createTestPlugin(WegManagerPlugin, { app });
  plugins.push(loaded.plugin);
  await loaded.registry.load();
  return loaded;
};

afterEach(() => {
  for (const plugin of plugins.splice(0)) plugin.unload();
  document.body.replaceChildren();
});

describe("opening the setup on activation (PBI-74)", () => {
  it("does not reveal a setup tab after unload while its view was opening", async () => {
    const app = new App();
    const leaf = app.workspace.getLeaf("tab");
    const controller = new AbortController();
    let finish: (() => void) | undefined;
    const opening = new Promise<void>((resolve) => {
      finish = resolve;
    });
    vi.spyOn(app.workspace, "getLeaf").mockReturnValue(leaf);
    vi.spyOn(leaf, "setViewState").mockReturnValue(opening);
    const reveal = vi.spyOn(app.workspace, "revealLeaf");
    const workspace = app.workspace as unknown as Parameters<typeof openSetupTab>[0];
    const launched = openSetupTab(workspace, setup, controller.signal);
    controller.abort();
    finish?.();
    await launched;
    expect(reveal).not.toHaveBeenCalled();
  });

  it("does not automatically open a cold layout and waits for readiness after explicit activation", async () => {
    const app = new App();
    app.workspace.layoutReady = false;
    const { plugin, registry } = await load(app);
    expect(routes(app)).toEqual([]);
    plugin.onUserEnable();
    await flushPromises();
    expect(routes(app)).toEqual([]);
    app.workspace.markLayoutReady();
    await eventually(() => expect(routes(app)).toEqual([setup]));
    expect(app.vault.getFiles()).toEqual([]);
    expect(registry.saved).toEqual([]);
    expect(recordedNotices()).toEqual([]);
  });

  it("keeps a working tab open and reuses an existing setup tab on simultaneous activations", async () => {
    const { app, plugin } = await load();
    await addRoute(app, settings);
    const active = vi.spyOn(app.workspace, "setActiveLeaf");
    plugin.onUserEnable();
    plugin.onUserEnable();
    await eventually(() => expect(active).toHaveBeenCalledTimes(2));
    expect(routes(app)).toEqual([settings, setup]);
    expect(active.mock.calls[0]?.[0]).toBe(leaves(app)[1]);
    expect(active.mock.calls[1]?.[0]).toBe(leaves(app)[1]);
  });

  it("skips automatic setup when a valid community already exists and opens overview on demand", async () => {
    const app = new App();
    app.vault.seedFile(setupPath, community);
    await app.metadataCache.whenIndexed();
    const { plugin, registry } = await load(app);
    plugin.onUserEnable();
    await flushPromises();
    expect(routes(app)).toEqual([]);
    await registry.runCommand("open-view");
    expect(routes(app)).toEqual([overview]);
    await leaves(app)[0]?.setViewState({ type: SHELL_VIEW_TYPE, state: { route: settings } });
    await registry.runCommand("open-view");
    expect(routes(app)).toEqual([settings]);
  });

  it("shows loading for a manual open and follows the completed inventory to overview", async () => {
    const app = new App();
    app.metadataCache.withholdIndex(setupPath);
    app.vault.seedFile(setupPath, community);
    const { registry } = await load(app);
    await registry.runCommand("open-view");
    expect(routes(app)).toEqual([setup]);
    await eventually(() =>
      expect(document.querySelector("[data-testid=setup-loading]")).not.toBeNull(),
    );
    app.metadataCache.restoreIndex(setupPath);
    await eventually(() => expect(routes(app)).toEqual([overview]));
  });

  it("opens setup for an empty vault from the regular open-view command", async () => {
    const { app, registry } = await load();
    expect(routes(app)).toEqual([]);
    await registry.runCommand("open-view");
    expect(routes(app)).toEqual([setup]);
    expect(app.vault.getFiles()).toEqual([]);
    expect(registry.saved).toEqual([]);
  });

  it("reopens a retained draft after a community was added to the vault externally", async () => {
    const { app, registry } = await load();
    await registry.runCommand("open-view");
    await eventually(() => expect(setupName()).not.toBeNull());
    const input = setupName();
    if (input === null) throw new Error("Missing setup name field");
    input.value = "Entwurf Beispiel";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await flushPromises();
    for (const leaf of leaves(app)) leaf.detach();

    app.vault.seedFile(setupPath, community);
    await app.metadataCache.whenIndexed();
    await addRoute(app, settings);
    await eventually(() =>
      expect(document.querySelector("[data-testid=community-name]")?.textContent).toContain(
        "Testgemeinschaft",
      ),
    );
    await registry.runCommand("open-view");
    await eventually(() => {
      expect(routes(app)).toEqual([settings, setup]);
      expect(setupName()?.value).toBe("Entwurf Beispiel");
    });
  });

  it("offers setup when the only existing community cannot be selected", async () => {
    const app = new App();
    const incomplete = community.replace("short_code: TG\n", "");
    app.vault.seedFile(setupPath, incomplete);
    await app.metadataCache.whenIndexed();
    const { plugin } = await load(app);
    plugin.onUserEnable();
    await eventually(() => expect(routes(app)).toEqual([setup]));
    const saved = app.vault.getFileByPath(setupPath);
    if (saved === null) throw new Error("Missing community fixture.");
    expect(await app.vault.read(saved)).toBe(incomplete);
  });

  it("cancels a pending activation when the plugin unloads before the workspace is ready", async () => {
    const app = new App();
    app.workspace.layoutReady = false;
    const { plugin } = await load(app);
    plugin.onUserEnable();
    await flushPromises();
    plugin.unload();
    app.workspace.markLayoutReady();
    await flushPromises();
    expect(routes(app)).toEqual([]);
    expect(recordedNotices()).toEqual([]);
  });
});
