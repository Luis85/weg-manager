import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { community, fileText, writeNotes } from "../communities";
import {
  MANAGER,
  berlinToday,
  matterFixtureNote,
  offsetDay,
  writeCommunityAndManager,
} from "../matters";
import { ROOT, installConsoleSpy, openFrameScreen, openView, pluginProblems } from "../support";
import { de } from "../texts";

const AW = community(1, { name: "Ahornweg", short_code: "AW" });
const MATTER = "matter-00000000-0000-4000-8000-000000000001";
const SOURCE = "source-00000000-0000-4000-8000-000000000002";
const MATTER_PATH = "WEG Manager/Vorgänge/Beleuchtung.md";
const OUTCOME = "Beleuchtung im Treppenhaus funktioniert";

const seedMatter = async (today: string, originalDue: string) => {
  await writeCommunityAndManager(AW);
  await writeNotes([
    [
      MATTER_PATH,
      matterFixtureNote("matter", {
        id: MATTER,
        number: 1,
        community_id: AW.id,
        kind: "manager_promise",
        topic: "Beleuchtung",
        outcome: OUTCOME,
        responsible_id: MANAGER,
        promised_on: offsetDay(today, -14),
        due_on: originalDue,
        due_kind: "promise",
        due_checked: "confirmed",
        status: "open",
        source: "Mail",
        next_step: "Termin prüfen",
      }),
    ],
    [
      "WEG Manager/Quellen/Rückmeldung zur Beleuchtung.md",
      matterFixtureNote("source", {
        id: SOURCE,
        subject: "Rückmeldung zur Beleuchtung",
        kind: "mail",
        community_id: AW.id,
        matter_ids: [MATTER],
        received_on: today,
        origin: "Verwaltung",
      }),
    ],
  ]);
};

const root = () => browser.$(ROOT);
const control = (name: string) => root().$(`[data-testid="reaction-${name}"]`);
const openReaction = async (kind: string, text: string) => {
  await control("open").click();
  await control("kind").selectByAttribute("value", kind);
  await control("text").setValue(text);
};
const save = async () => {
  await expect(control("save")).not.toHaveAttribute("aria-disabled", "true");
  await control("save").click();
  await expect(control("form")).not.toExist();
  return (await fileText(MATTER_PATH)) ?? "";
};

describe("classifying reactions (PBI-23)", function () {
  it("keeps an undated reply open, accepts a new date and confirms fulfilment from the shared dialog", async function () {
    const today = berlinToday();
    const originalDue = offsetDay(today, -2);
    const acceptedDue = offsetDay(today, 5);
    await installConsoleSpy();
    await seedMatter(today, originalDue);
    await openView();
    await openFrameScreen(de.week.route, "week-screen");

    await openReaction("reply", "Wir kümmern uns.");
    await control("origin").setValue("E-Mail der Verwaltung");
    const replied = await save();
    expect(replied).toContain(`due_on: ${originalDue}`);
    expect(replied).toContain("status: open");
    expect(replied).toContain("- ? Wir kümmern uns.");
    expect(replied).toContain("[kind:: reply]");

    await openReaction("new_date", "Neuen Termin ausdrücklich akzeptiert.");
    await control("source").selectByAttribute("value", SOURCE);
    await control("due").setValue(acceptedDue);
    await control("confirm").waitForEnabled();
    await control("confirm").click();
    const accepted = await save();
    expect(accepted).toContain(`due_on: ${acceptedDue}`);
    expect(accepted).toContain("due_checked: confirmed");
    expect(accepted).toContain(`previous:: ${originalDue}`);
    expect(accepted).toContain(`source_id:: ${SOURCE}`);
    expect(accepted).toContain("status: open");
    const assessment = root().$("[data-testid=escalation-assessment]");
    await assessment.waitForDisplayed();
    await expect(assessment).toHaveText(expect.stringContaining(acceptedDue));
    await expect(root().$("[data-testid=escalation-proposal]")).not.toExist();

    await openFrameScreen(de.matters.route, "matters-screen");
    await root().$("[data-testid=matter-history-toggle]").click();
    await openReaction("partial", "Leuchte montiert.");
    await control("source").selectByAttribute("value", SOURCE);
    await control("remaining").setValue("Funktionstest steht aus.");
    const partial = await save();
    expect(partial).toContain("[kind:: partial]");
    expect(partial).toContain("Funktionstest steht aus.");
    expect(partial).toContain("status: open");

    await openReaction("fulfilment", "Funktion am Treppenaufgang geprüft.");
    await control("source").selectByAttribute("value", SOURCE);
    await control("date").setValue(today);
    await expect(control("form")).toHaveText(expect.stringContaining(OUTCOME));
    await control("confirm").waitForEnabled();
    expect(await control("confirm").isSelected()).toBe(false);
    await control("confirm").click();
    const fulfilled = await save();
    expect(fulfilled).toContain("status: done");
    expect(fulfilled).toContain(`done_on: ${today}`);
    expect(fulfilled).toContain("[kind:: fulfilment]");
    expect(fulfilled).toContain(`expected_outcome:: ${OUTCOME}`);
    expect(fulfilled).toContain("[kind:: partial]");
    expect(fulfilled).toContain("[kind:: new_date]");
    expect(await pluginProblems()).toEqual([]);
  });
});
