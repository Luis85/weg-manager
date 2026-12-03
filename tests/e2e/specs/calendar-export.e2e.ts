import { browser, expect } from "@wdio/globals";
import { before, describe, it } from "mocha";
import { community, fileText, writeNote, writeNotes } from "../communities";
import { MANAGER, matterFixtureNote, writeCommunityAndManager } from "../matters";
import {
  ROOT,
  cacheIdle,
  installConsoleSpy,
  openFrameScreen,
  openView,
  pluginProblems,
} from "../support";
import { de } from "../texts";

const COMMUNITY = community(1, { short_code: "AG" });
const MATTER = "matter-00000000-0000-4000-8000-000000000001";
const MATTER_PATH = "WEG Manager/Vorgänge/Interner Auftrag.md";
const PRIVATE = "Interne Vorgangsnotiz";
const PRIVATE_TODO = "Interner To-do-Titel";
const PAUSE_DAY = "2026-12-10";
const CHANGED_DAY = "2026-12-11";
const control = (key: string) => browser.$(ROOT).$(`[data-testid="${key}"]`);
const matterNote = (day: string) =>
  matterFixtureNote("matter", {
    id: MATTER,
    community_id: COMMUNITY.id,
    number: 5,
    kind: "question",
    topic: PRIVATE,
    outcome: PRIVATE,
    responsible_id: MANAGER,
    status: "open",
    source: PRIVATE,
    next_step: PRIVATE,
    due_on: "2026-12-20",
    follow_up_on: day,
  }) + PRIVATE;

const exportedPaths = () =>
  browser.executeObsidian(({ app }) =>
    app.vault
      .getFiles()
      .map(({ path }) => path)
      .filter((path) => path.startsWith("WEG Manager/Kalender/") && path.endsWith(".ics"))
      .toSorted(),
  );
const enter = async (target: "matter" | "todo") => {
  await openFrameScreen(de.matters.route, "matters-screen");
  if (target === "matter") await control("matter-history-toggle").click();
  else await control("segment-todos").click();
  await control(`${target}-calendar-open`).click();
  await control("calendar-export-screen").waitForDisplayed();
};
const save = async () => {
  const existing = await exportedPaths();
  await control("calendar-save").click();
  await browser.waitUntil(async () => (await exportedPaths()).length > existing.length);
  const path = (await exportedPaths()).find((current) => !existing.includes(current));
  if (path === undefined) throw new Error("Missing calendar file.");
  return ((await fileText(path)) ?? "").replace(/\r?\n[ \t]/g, "");
};

describe("local calendar export (PBI-40)", function () {
  before(async function () {
    await installConsoleSpy();
    await writeCommunityAndManager(COMMUNITY);
    await writeNotes([
      [MATTER_PATH, matterNote(PAUSE_DAY)],
      [
        "WEG Manager/To-dos/Interne Aufgabe.md",
        matterFixtureNote("todo", {
          id: "todo-00000000-0000-4000-8000-000000000002",
          community_id: COMMUNITY.id,
          matter_id: MATTER,
          title: PRIVATE_TODO,
          status: "open",
          responsible: "board",
          due_on: "2026-12-12",
        }),
      ],
    ]);
    await openView();
  });

  it("writes a selected all-day follow-up and keeps its identity after a date change", async function () {
    await enter("matter");
    await control("calendar-date").selectByAttribute("value", "follow-up");
    await control("calendar-title").setValue("Eigener Zusatz");
    await control("calendar-prepare").click();
    await expect(control("calendar-preview")).toHaveText(expect.stringContaining("Eigener Zusatz"));
    expect(await exportedPaths()).toEqual([]);
    const first = await save();
    expect(first).toContain("DTSTART;VALUE=DATE:20261210");
    expect(first).toContain("Eigener Zusatz");
    expect(first).not.toContain(PRIVATE);
    const uid = /^UID:[^\r\n]+/m.exec(first)?.[0];
    expect(uid).toBeDefined();

    await writeNote(MATTER_PATH, matterNote(CHANGED_DAY));
    await cacheIdle();
    await enter("matter");
    await control("calendar-date").selectByAttribute("value", "follow-up");
    await control("calendar-prepare").click();
    await control("calendar-date-changed").waitForDisplayed();
    const second = await save();
    expect(second).toContain("DTSTART;VALUE=DATE:20261211");
    expect(/^UID:[^\r\n]+/m.exec(second)?.[0]).toBe(uid);
  });

  it("previews the to-do due date with a neutral title", async function () {
    await enter("todo");
    await control("calendar-date").selectByAttribute("value", "due");
    await control("calendar-prepare").click();
    await control("calendar-preview").waitForDisplayed();
    const text = await save();
    expect(text).toContain("DTSTART;VALUE=DATE:20261212");
    expect(text).not.toContain(PRIVATE_TODO);
    expect(await pluginProblems()).toEqual([]);
  });
});
