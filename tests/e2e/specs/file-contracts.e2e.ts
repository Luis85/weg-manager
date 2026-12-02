import { readdirSync } from "node:fs";
import { browser, expect } from "@wdio/globals";
import { unzipSync } from "fflate";
import { describe, it } from "mocha";
import { openSection } from "../communities";
import { ROOT, installConsoleSpy, openView, pluginProblems } from "../support";
import { de } from "../texts";

const DESTINATION = "WEG Manager/Dokumentation/WEG-Manager-Dateivertraege.zip";
const contracts = readdirSync(new URL("../../../docs/contracts/", import.meta.url))
  .filter((name) => name.endsWith(".md"))
  .map((name) => `contracts/${name}`);

const savedBytes = () =>
  browser.executeObsidian(async ({ app }, path) => {
    const file = app.vault.getFileByPath(path);
    if (file === null) return null;
    return [...new Uint8Array(await app.vault.readBinary(file))];
  }, DESTINATION);

describe("local file contracts (PBI-41)", function () {
  it("saves all Markdown contracts and a guide from Settings Help on request", async function () {
    await installConsoleSpy();
    await openView();
    await browser.$(ROOT).$("[data-testid=settings-sections]").waitForDisplayed();
    await openSection(de.shell.help.title);
    const root = browser.$(ROOT);
    const save = root.$("[data-testid=help-file-contracts-save]");
    await save.waitForClickable();
    expect(await savedBytes()).toBeNull();

    await save.click();
    await expect(root.$("[data-testid=help-file-contracts-saved]")).toHaveText(
      expect.stringContaining(DESTINATION),
    );
    const bytes = await savedBytes();
    if (bytes === null) throw new Error("Missing file contracts ZIP");
    const files = unzipSync(Uint8Array.from(bytes));
    expect(Object.keys(files).toSorted()).toEqual(["Dateivertraege.md", ...contracts].toSorted());
    expect(await pluginProblems()).toEqual([]);
  });
});
