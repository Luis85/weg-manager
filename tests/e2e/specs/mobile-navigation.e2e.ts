import { browser, expect } from "@wdio/globals";
import { before, describe, it } from "mocha";
import { FOLDER, community, communityText, writeNotes } from "../communities";
import { writeCommunityAndManager } from "../matters";
import { ROOT, openFrameScreen, openView, sizePluginPane } from "../support";
import { de } from "../texts";

const navigation = () => browser.$(ROOT).$("[data-testid=frame-navigation]");
const current = () => navigation().$("button[aria-current=page]");

const navigationGeometry = () =>
  browser.execute((rootSelector) => {
    const root = document.querySelector(rootSelector);
    const nav = root?.querySelector("[data-testid=frame-navigation]");
    if (!root || !nav) throw new Error("frame navigation is missing");
    const edge = nav.getBoundingClientRect();
    const targets = Array.from(
      nav.querySelectorAll("li button, [data-testid=frame-history] button, button[role=radio]"),
    );
    return {
      paneWidth: root.getBoundingClientRect().width,
      labels: targets.map((button) => {
        const { width, height, left, right } = button.getBoundingClientRect();
        return {
          name: button.getAttribute("aria-label") ?? button.textContent?.trim(),
          fits: left >= edge.left && right <= edge.right,
          width,
          height,
        };
      }),
    };
  }, ROOT);

describe("mobile pilot navigation (PBI-33)", () => {
  before(() => writeCommunityAndManager(community(1)));

  it("keeps routes and history touchable in narrow panes and available from the keyboard", async () => {
    await openView();
    await openFrameScreen(de.overview.route, "overview-screen");
    await expect(current()).toHaveText(de.overview.route);
    await navigation().$("button[role=radio]").waitForDisplayed();

    for (const requestedWidth of [390, 320]) {
      await sizePluginPane(requestedWidth);
      const { paneWidth, labels } = await navigationGeometry();
      expect(paneWidth).toBe(requestedWidth);
      expect(labels.map(({ name }) => name)).toEqual(
        expect.arrayContaining([
          de.shell.frame.back,
          de.shell.frame.forward,
          de.overview.route,
          de.week.route,
        ]),
      );
      expect(
        labels.filter(({ fits, width, height }) => !fits || width < 44 || height < 44),
      ).toEqual([]);
    }

    await openFrameScreen(de.week.route, "week-screen");
    await expect(current()).toHaveText(de.week.route);
    const back = navigation().$(`button[aria-label="${de.shell.frame.back}"]`);
    await browser.execute((button: HTMLElement) => button.focus(), await back);
    await browser.keys("Enter");
    await browser.$(ROOT).$("[data-testid=overview-screen]").waitForDisplayed();
    await expect(current()).toHaveText(de.overview.route);
  });

  it("can scroll from the wrapped navigation to a screen action in a short pane", async () => {
    const additional = [2, 3, 4, 5].map((n) =>
      community(n, { name: `Gemeinschaft am Blumenweg ${n}` }),
    );
    await writeNotes(
      additional.map((entry) => [`${FOLDER}/${entry.name}.md`, communityText(entry)]),
    );
    await openView();
    await openFrameScreen(de.overview.route, "overview-screen");
    await expect(navigation().$$("button[role=radio]")).toBeElementsArrayOfSize(5);
    await sizePluginPane(320, 300);

    const root = browser.$(ROOT);
    const frame = root.$("[data-testid=app-frame]");
    const openWeek = frame.$("[data-testid=overview-open-week]");
    expect(await frame.getSize("height")).toBe(300);
    expect(await navigation().getSize("height")).toBeGreaterThan(300);
    await openWeek.scrollIntoView({ block: "center" });
    expect(await openWeek.isClickable()).toBe(true);
    await openWeek.click();
    await root.$("[data-testid=week-screen]").waitForDisplayed();
  });
});
