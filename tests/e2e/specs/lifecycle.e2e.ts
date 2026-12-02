import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { obsidianPage } from "wdio-obsidian-service";
import { FOLDER, community, communityText, writeNote } from "../communities";
import {
  PLUGIN_ID,
  ROOT,
  VIEW_TYPE,
  installConsoleSpy,
  leafCount,
  openDefaultView,
  pluginProblems,
  readData,
} from "../support";

const RIBBON = '.side-dock-ribbon-action[aria-label="WEG Manager"]';
const SETUP = "[data-testid=setup-screen]";
const OVERVIEW = "[data-testid=overview-screen]";

/**
 * The plugin's live entries in Obsidian's ribbon list, which also feeds the ribbon's context menu.
 * Obsidian keeps a released entry (for order and hidden state) but drops its button and callback.
 */
const ribbonEntries = () =>
  browser.executeObsidian(({ app }, id) => {
    type Item = { id: string; buttonEl?: HTMLElement; callback?: unknown };
    const { items } = app.workspace.leftRibbon as unknown as { items: Item[] };
    return items.filter(
      (item) =>
        item.id === `${id}:WEG Manager` &&
        (item.buttonEl !== undefined || item.callback !== undefined),
    ).length;
  }, PLUGIN_ID);

const viewRoutes = () =>
  browser.executeObsidian(
    ({ app }, type) =>
      app.workspace.getLeavesOfType(type).map((leaf) => leaf.getViewState().state?.["route"]),
    VIEW_TYPE,
  );

const closeViews = () =>
  browser.executeObsidian(async ({ app }, type) => {
    for (const leaf of app.workspace.getLeavesOfType(type)) leaf.detach();
    await (app.workspace as unknown as { saveLayout(): Promise<void> }).saveLayout();
  }, VIEW_TYPE);

/** Enter the same plugin manager path Obsidian uses to activate after an update. */
const enableAfterUpdate = () =>
  browser.executeObsidian(async ({ app }, id) => {
    const plugins = (
      app as unknown as {
        plugins: { enablePlugin(id: string, userInitiated: boolean): Promise<unknown> };
      }
    ).plugins;
    await plugins.enablePlugin(id, true);
  }, PLUGIN_ID);

const workingFolderExists = () =>
  browser.executeObsidian(({ app }) => app.vault.adapter.exists("WEG Manager"));

/** Real manual opens, restarts, update-path activations and a clean console (PBI-74). */
describe("plugin lifecycle in Obsidian", function () {
  it("starts silently and opens the setup when requested in an empty vault", async function () {
    await installConsoleSpy();
    expect(await ribbonEntries()).toBe(1);
    expect(await leafCount()).toBe(0);
    await openDefaultView();
    const root = browser.$(ROOT);
    await expect(root.$(SETUP)).toBeDisplayed();
    await expect(root.$("[data-testid=frame-navigation]")).not.toBeDisplayed();
    expect(await viewRoutes()).toEqual([{ name: "setup" }]);
    expect(await workingFolderExists()).toBe(false);
    expect(await readData()).toBeNull();
  });

  it("reveals the open view instead of opening a second one", async function () {
    await openDefaultView();
    expect(await leafCount()).toBe(1);
  });

  it("reveals the existing setup without replacing a working tab", async function () {
    await browser.executeObsidian(async ({ app }, type) => {
      await app.workspace.getLeaf("tab").setViewState({
        type,
        active: true,
        state: { route: { name: "settings", section: "communities" } },
      });
    }, VIEW_TYPE);
    await expect(browser.$$(ROOT)).toBeElementsArrayOfSize(2);
    await openDefaultView();
    const routes = await viewRoutes();
    expect(routes).toHaveLength(2);
    expect(routes).toContainEqual({ name: "setup" });
    expect(routes).toContainEqual({ name: "settings", section: "communities" });
    const activeRoute = await browser.executeObsidian(
      ({ app }) => app.workspace.getMostRecentLeaf()?.getViewState().state?.["route"],
    );
    expect(activeRoute).toEqual({ name: "setup" });
    await browser.executeObsidian(({ app }, type) => {
      const current = app.workspace.getMostRecentLeaf();
      app.workspace
        .getLeavesOfType(type)
        .find((leaf) => leaf !== current)
        ?.detach();
    }, VIEW_TYPE);
    await expect(browser.$$(ROOT)).toBeElementsArrayOfSize(1);
    await expect(browser.$(ROOT).$(SETUP)).toBeDisplayed();
  });

  it("automatically opens one setup and keeps one ribbon icon on manual activation", async function () {
    for (let cycle = 1; cycle <= 3; cycle += 1) {
      // Obsidian itself removes ribbon icon and commands on unload; that is not checked here.
      await obsidianPage.disablePlugin(PLUGIN_ID);
      await expect(browser.$$(ROOT)).toBeElementsArrayOfSize(0);

      await obsidianPage.enablePlugin(PLUGIN_ID);
      await expect(browser.$$(RIBBON)).toBeElementsArrayOfSize(1);
      expect(await ribbonEntries()).toBe(1);
      // A re-render of the ribbon keeps exactly one icon.
      await browser.executeObsidian(({ app }) => {
        (app.workspace.leftRibbon as unknown as { onChange(save: boolean): void }).onChange(false);
      });
      await expect(browser.$$(RIBBON)).toBeElementsArrayOfSize(1);
      await expect(browser.$(ROOT).$(SETUP)).toBeDisplayed();
      await expect(browser.$$(ROOT)).toBeElementsArrayOfSize(1);
    }
    expect(await workingFolderExists()).toBe(false);
    expect(await readData()).toBeNull();
  });

  it("stays closed across restart and opens setup through the update path in an empty vault", async function () {
    await closeViews();
    await browser.reloadObsidian();
    await installConsoleSpy();
    await expect(browser.$(RIBBON)).toBeDisplayed();
    expect(await leafCount()).toBe(0);

    await obsidianPage.disablePlugin(PLUGIN_ID);
    await enableAfterUpdate();
    await expect(browser.$(ROOT).$(SETUP)).toBeDisplayed();
    expect(await leafCount()).toBe(1);
    expect(await workingFolderExists()).toBe(false);
    expect(await readData()).toBeNull();
  });

  it("keeps an existing vault closed during enable, update and restart and opens overview on request", async function () {
    await closeViews();
    await writeNote(`${FOLDER}/Gemeinschaft.md`, communityText(community(1)));
    await obsidianPage.disablePlugin(PLUGIN_ID);
    await enableAfterUpdate();
    expect(await leafCount()).toBe(0);
    await obsidianPage.disablePlugin(PLUGIN_ID);
    await obsidianPage.enablePlugin(PLUGIN_ID);
    expect(await leafCount()).toBe(0);

    await browser.reloadObsidian();
    await installConsoleSpy();
    await expect(browser.$(RIBBON)).toBeDisplayed();
    expect(await leafCount()).toBe(0);
    await openDefaultView();
    await expect(browser.$(ROOT).$(OVERVIEW)).toBeDisplayed();
    expect(await viewRoutes()).toEqual([{ name: "overview" }]);
  });

  it("logged no error or warning from the plugin and no uncaught error", async function () {
    expect(await pluginProblems()).toEqual([]);
  });
});
