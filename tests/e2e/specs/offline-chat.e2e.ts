import { browser, expect } from "@wdio/globals";
import { before, describe, it } from "mocha";
import { community, filesIn, openSection, writeNote } from "../communities";
import { MANAGER, matterFixtureNote, writeCommunityAndManager } from "../matters";
import { openFrameScreen, openView, ROOT } from "../support";
import { de } from "../texts";

const COMMUNITY = community(1, { name: "Testgemeinschaft" });
const CASE_ID = "matter-00000000-0000-4000-8000-000000000001";
const control = (id: string) => browser.$(ROOT).$('[data-testid="' + id + '"]');

describe("offline chat preparation (PBI-47)", function () {
  before(async function () {
    await writeCommunityAndManager(COMMUNITY);
    await writeNote(
      "WEG Manager/Vorgänge/Prüfung.md",
      matterFixtureNote("matter", {
        id: CASE_ID,
        community_id: COMMUNITY.id,
        number: 1,
        kind: "manager_promise",
        topic: "Beleuchtung",
        outcome: "Synthetische Prüfung",
        responsible_id: MANAGER,
        status: "open",
        source: "Beleg",
        next_step: "Messprotokoll prüfen",
      }) + "\nInterne synthetische Randnotiz.\n",
    );
    await openView();
  });

  it("reviews an explicitly selected excerpt and keeps sending unavailable", async function () {
    await openFrameScreen(de.shell.frame.settings, "settings-screen");
    await openSection(de.shell.help.title);
    await control("help-open-chat").waitForClickable();
    await control("help-open-chat").click();
    await expect(control("chat-screen")).toBeDisplayed();
    await expect(control("chat-runtime")).toHaveText(expect.stringContaining("nicht verfügbar"));
    await expect(control("chat-runtime-check-button")).toBeEnabled();
    await expect(control("chat-runtime-check-result")).not.toExist();
    await expect(control("chat-pilot")).not.toExist();

    await control("chat-prompt").setValue("Welche Angaben liegen vor?");
    await control("chat-context-choice").waitForClickable();
    await control("chat-context-choice").click();
    await control("chat-review").click();
    await expect(control("chat-preview")).toHaveText(
      expect.stringContaining("Messprotokoll prüfen"),
    );
    await expect(control("chat-preview")).not.toHaveText(
      expect.stringContaining("Interne synthetische Randnotiz"),
    );
    await expect(control("chat-send")).toBeDisabled();
    expect(await filesIn("WEG Manager/KI-Gespräche")).toEqual([]);
  });
});
