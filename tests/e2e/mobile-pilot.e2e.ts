import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { community, writeNotes } from "./communities";
import { MANAGER, berlinToday, matterFixtureNote, writeCommunityAndManager } from "./matters";
import {
  ROOT,
  installConsoleSpy,
  openDefaultView,
  openFrameScreen,
  pluginProblems,
} from "./support";
import { de } from "./texts";

const COMMUNITY = community(1, { name: "Ahornweg", short_code: "AW" });
const MATTER = "matter-00000000-0000-4000-8000-000000000001";
const OTHER_MATTER = "matter-00000000-0000-4000-8000-000000000002";
const ORIGINAL = "WEG Manager/Quellen/Original der Portalnachricht.md";
const SUBJECT = "Nachricht zur Treppenhausbeleuchtung";
const UPDATE = "Die Verwaltung hat einen Termin angekündigt.";
const OUTCOME = "Beleuchtung reparieren";

const seed = async (day: string) => {
  await writeCommunityAndManager(COMMUNITY);
  await writeNotes([
    [
      "WEG Manager/Vorgänge/Treppenhaus.md",
      matterFixtureNote("matter", {
        id: MATTER,
        number: 1,
        community_id: COMMUNITY.id,
        kind: "manager_promise",
        topic: "Treppenhaus",
        outcome: OUTCOME,
        responsible_id: MANAGER,
        status: "open",
        due_on: day,
        due_kind: "promise",
        due_checked: "confirmed",
        source: "Portal",
      }),
    ],
    [
      "WEG Manager/Vorgänge/Hof.md",
      matterFixtureNote("matter", {
        id: OTHER_MATTER,
        number: 2,
        community_id: COMMUNITY.id,
        kind: "board_task",
        topic: "Hof",
        outcome: "Briefkasten markieren",
        status: "open",
        source: "Notiz",
      }),
    ],
    [
      "WEG Manager/Quellen/Portalnachricht.md",
      `${matterFixtureNote("source", {
        id: "source-00000000-0000-4000-8000-000000000001",
        subject: SUBJECT,
        kind: "portal",
        community_id: COMMUNITY.id,
        matter_ids: [MATTER],
        received_on: day,
        origin: "Verwaltung",
        files: [`[[${ORIGINAL}]]`],
      })}\n${UPDATE}\n`,
    ],
    [ORIGINAL, "Original aus dem Testportal.\n"],
  ]);
};

describe("mobile pilot (PBI-33)", () => {
  it("checks the situation and a source in Obsidian's mobile emulation", async () => {
    expect(await browser.execute(() => document.body.classList.contains("is-mobile"))).toBe(true);
    await installConsoleSpy();
    const today = berlinToday();
    await seed(today);
    await openDefaultView();

    const root = browser.$(ROOT);
    await root.$("[data-testid=frame-navigation]").waitForDisplayed();
    expect(await root.getSize("width")).toBeLessThanOrEqual(390);
    expect(await browser.execute(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
    const content = root.$("[data-testid=app-frame] > div > section");
    expect(
      Number.parseFloat((await content.getCSSProperty("padding-bottom")).value ?? ""),
    ).toBeGreaterThanOrEqual(140);
    await openFrameScreen(de.overview.route, "overview-screen", root);
    const matter = root.$(`[data-testid=overview-matter][data-matter-id="${MATTER}"]`);
    await expect(matter.$("[data-testid=overview-deadline]")).toHaveText(
      expect.stringContaining(today),
    );
    await expect(root.$("[data-testid=overview-portal-gap]")).toHaveText(
      expect.stringContaining(SUBJECT),
    );
    await root.$("[data-testid=overview-portal-review]").click();
    const preview = root.$("[data-testid=overview-portal-preview]");
    await preview.waitForDisplayed();
    await expect(preview).toHaveText(UPDATE);
    await root.$("[data-testid=overview-portal-confirm]").click();
    await expect(root.$("[data-testid=overview-portal-gap]")).not.toExist();

    await matter.$("[data-testid=overview-open-matter]").click();
    await root.$("[data-testid=matters-screen]").waitForDisplayed();
    const card = root.$(`[data-testid=matter][data-card-key="id:${MATTER}"]`);
    await expect(card.$("[data-testid=matter-name]")).toHaveText(OUTCOME);
    await expect(root.$(`[data-testid=matter][data-card-key="id:${OTHER_MATTER}"]`)).not.toExist();
    await expect(card.$("[data-testid=source-body]")).toHaveText(UPDATE);
    const original = card.$("[data-testid=source-open]");
    await original.waitForDisplayed();
    await original.click();
    await browser.waitUntil(() =>
      browser.executeObsidian(
        ({ app }, path) => app.workspace.getActiveFile()?.path === path,
        ORIGINAL,
      ),
    );

    await openDefaultView();
    await root.$("[data-testid=matters-screen]").waitForDisplayed();
    await root.$(`button[aria-label="${de.shell.frame.back}"]`).click();
    await root.$("[data-testid=overview-screen]").waitForDisplayed();
    await expect(matter.$("[data-testid=overview-open-matter]")).toBeFocused();
    expect(await pluginProblems()).toEqual([]);
  });
});
