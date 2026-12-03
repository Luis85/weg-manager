import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { community, filesIn } from "../communities";
import { writeCommunityAndManager } from "../matters";
import {
  eventually,
  openFrameScreen,
  openView,
  PLUGIN_ID,
  ROOT,
  runObsidianCommand,
  VIEW_TYPE,
} from "../support";
import { de } from "../texts";

const WEEK_HINT = "[data-testid=area-hint-week]";
const control = (key: string) => browser.$(ROOT).$('[data-testid="' + key + '"]');
const openWeek = () => openFrameScreen(de.week.route, "week-screen");

const activate = (inMain: boolean) =>
  browser.executeObsidian(
    ({ app }, type, main) => {
      const { workspace } = app;
      const mainDocument = workspace.containerEl.ownerDocument;
      const leaf = workspace
        .getLeavesOfType(type)
        .find(({ view }) => (view.containerEl.ownerDocument === mainDocument) === main);
      if (leaf === undefined) throw new Error("Missing plugin view");
      leaf.view.containerEl.ownerDocument.defaultView?.focus();
      workspace.setActiveLeaf(leaf, { focus: true });
    },
    VIEW_TYPE,
    inMain,
  );

const hintOwners = () =>
  browser.executeObsidian(
    ({ app }, type, selector) => {
      const { workspace } = app;
      const mainDocument = workspace.containerEl.ownerDocument;
      const owners = { main: 0, popout: 0 };
      for (const { view } of workspace.getLeavesOfType(type)) {
        const key = view.containerEl.ownerDocument === mainDocument ? "main" : "popout";
        owners[key] += view.containerEl.querySelectorAll(selector).length;
      }
      return owners;
    },
    VIEW_TYPE,
    WEEK_HINT,
  );

describe("first-use area hints (PBI-77)", function () {
  it("shows one hint across two windows and lets Escape dismiss it in the active pop-out", async function () {
    await writeCommunityAndManager(community(1, { name: "Testgemeinschaft Hinweis" }));
    await openView();
    await openWeek();
    await expect(control("area-hint-week")).toBeDisplayed();
    await expect(control("week-hint-decisions")).not.toExist();

    const main = await browser.getWindowHandle();
    await browser.executeObsidian(async ({ app }, type) => {
      const { workspace } = app;
      const second = workspace.getLeaf("tab");
      await second.setViewState({ type, active: true, state: { route: { name: "week" } } });
      workspace.moveLeafToPopout(second);
    }, VIEW_TYPE);
    await browser.waitUntil(async () => (await browser.getWindowHandles()).length === 2);
    const popout = (await browser.getWindowHandles()).find((window) => window !== main);
    if (popout === undefined) throw new Error("Missing pop-out window");

    await browser.switchToWindow(popout);
    await activate(false);
    await eventually(hintOwners, { main: 0, popout: 1 }, "only the active pop-out shows the hint");
    await browser.switchToWindow(main);
    await activate(true);
    await eventually(
      hintOwners,
      { main: 1, popout: 0 },
      "the open hint follows the active main view",
    );
    await browser.switchToWindow(popout);
    await activate(false);
    await expect(control("area-hint-week")).toBeDisplayed();
    await expect(control("area-hint-dismiss")).not.toBeFocused();
    await browser.execute(() =>
      document.querySelector<HTMLElement>("[data-testid=week-hint-anchor]")?.focus(),
    );
    await expect(control("week-hint-anchor")).toBeFocused();
    await browser.keys("Escape");
    await eventually(hintOwners, { main: 0, popout: 0 }, "Escape dismisses the shared hint");
    await expect(control("week-hint-decisions")).toBeDisplayed();

    await browser.switchToWindow(main);
    await activate(true);
    await expect(control("area-hint-week")).not.toExist();
    await browser.executeObsidian(({ app }, type) => {
      const { workspace } = app;
      const mainDocument = workspace.containerEl.ownerDocument;
      workspace
        .getLeavesOfType(type)
        .find(({ view }) => view.containerEl.ownerDocument !== mainDocument)
        ?.detach();
    }, VIEW_TYPE);
    await browser.waitUntil(async () => (await browser.getWindowHandles()).length === 1);
  });

  it("keeps the dismissal after restart and shows the hint after a palette reset", async function () {
    await browser.reloadObsidian();
    await openView();
    await openWeek();
    await expect(control("week-hint-decisions")).toBeDisplayed();
    await expect(control("area-hint-week")).not.toExist();
    await runObsidianCommand(PLUGIN_ID + ":reset-hints");
    await expect(control("area-hint-week")).toBeDisplayed();
    await expect(control("week-hint-decisions")).not.toExist();
    expect(await filesIn("WEG Manager/Wochen")).toEqual([]);
  });
});
