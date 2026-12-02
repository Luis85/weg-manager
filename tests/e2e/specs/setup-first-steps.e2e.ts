import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { FOLDER, filesIn } from "../communities";
import {
  ROOT,
  installConsoleSpy,
  openDefaultView,
  openFrameScreen,
  pluginProblems,
} from "../support";
import { de } from "../texts";

const FIRST = "Gemeinschaft Beispiel";
const SECOND = "Garage Beispiel";

describe("first setup and first steps (F-25)", function () {
  it("reviews two communities, selects the first, and opens the guided record forms", async function () {
    await installConsoleSpy();
    await openDefaultView();
    const root = browser.$(ROOT);
    const control = (key: string) => root.$(`[data-testid="${key}"]`);
    await control("setup-field-name").waitForDisplayed();
    await expect(control("frame-navigation")).not.toBeDisplayed();

    await control("setup-field-name").setValue(FIRST);
    await control("setup-field-kind").setValue("WEG");
    await control("setup-add").click();
    await control("setup-field-name").setValue(SECOND);
    await control("setup-field-kind").setValue("Tiefgarage");
    await control("setup-review").click();
    const confirm = control("setup-confirm");
    await confirm.waitForDisplayed();
    expect(await filesIn(FOLDER)).toEqual([]);
    await confirm.click();

    await control("overview-screen").waitForDisplayed();
    await expect(control("overview-scope")).toHaveText(FIRST);
    expect(await filesIn(FOLDER)).toHaveLength(2);
    const firstMatter = control("first-steps-matter");
    await firstMatter.waitForDisplayed();
    await firstMatter.click();
    await control("contact-form").waitForDisplayed();
    await expect(control("kind-company")).toBeSelected();
    await control("field-name").setValue("Verwaltung Beispiel");
    await control("contact-save").click();
    await expect(control("contact-form")).not.toExist();

    await openFrameScreen(de.overview.route, "overview-screen", root);
    await expect(firstMatter).toBeDisplayed();
    await expect(control("first-steps-manager")).not.toExist();
    await firstMatter.click();
    await control("matter-form").waitForDisplayed();
    expect(await pluginProblems()).toEqual([]);
  });
});
