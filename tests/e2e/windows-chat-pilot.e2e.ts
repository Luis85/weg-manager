import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { community, openSection } from "./communities";
import { writeCommunityAndManager } from "./matters";
import { ROOT, installConsoleSpy, openFrameScreen, openView, pluginProblems } from "./support";
import { de } from "./texts";

describe("guarded Windows chat pilot (PBI-47)", () => {
  it("reviews a synthetic excerpt in the private build before any live approval", async () => {
    await installConsoleSpy();
    await writeCommunityAndManager(community(1, { name: "Pilot-Testgemeinschaft" }));
    await openView();
    await openFrameScreen(de.shell.frame.settings, "settings-screen");
    await openSection(de.shell.help.title);
    const root = browser.$(ROOT);
    await root.$("[data-testid=help-open-chat]").click();
    const pilot = root.$("[data-testid=chat-pilot]");
    await pilot.waitForDisplayed();
    const excerpt = pilot.$("[data-testid=chat-pilot-excerpt-deadline]");
    await excerpt.waitForClickable();
    if (!(await excerpt.isSelected())) await excerpt.click();
    await pilot.$("[data-testid=chat-pilot-review]").click();
    const preview = pilot.$("[data-testid=chat-pilot-preview]");
    await expect(preview).toHaveText(expect.stringContaining(de.chat.pilot.samples.deadline.text));
    await expect(preview).not.toHaveText(expect.stringContaining("Pilot-Testgemeinschaft"));
    await expect(pilot.$("[data-testid=chat-pilot-launch]")).toBeDisabled();
    expect(await pluginProblems()).toEqual([]);
  });
});
