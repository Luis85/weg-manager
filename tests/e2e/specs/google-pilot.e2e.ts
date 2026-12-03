import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { community } from "../communities";
import { writeCommunityAndManager } from "../matters";
import { ROOT, installConsoleSpy, openFrameScreen, openView, pluginProblems } from "../support";
import { de } from "../texts";

const control = (key: string) => browser.$(ROOT).$(`[data-testid="${key}"]`);

describe("optional Google desktop pilot", function () {
  it("opens from the Outbox and keeps the local workflow available without Google credentials", async function () {
    await installConsoleSpy();
    await writeCommunityAndManager(community(1));
    await openView();
    await openFrameScreen(de.outbox.route, "outbox-screen");
    await control("google-open").click();
    await expect(control("google-unavailable")).toHaveText(
      expect.stringContaining("Desktop-Pilot"),
    );
    await expect(control("google-connect")).not.toExist();
    await openFrameScreen(de.outbox.route, "outbox-screen");
    await expect(control("quarterly-open")).toBeDisplayed();
    expect(await pluginProblems()).toEqual([]);
  });
});
