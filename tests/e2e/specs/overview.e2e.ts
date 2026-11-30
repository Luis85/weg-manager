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
const SOURCE = "source-00000000-0000-4000-8000-000000000003";
const MATTER_PATH = "WEG Manager/Vorgänge/Treppenhaus.md";
const SOURCE_PATH = "WEG Manager/Quellen/Nachricht im Portal.md";

const nextMonday = (day: string) =>
  offsetDay(day, (8 - new Date(`${day}T12:00:00Z`).getUTCDay()) % 7);

const recorded = (day: string, text: string) =>
  `- ? ${text} [kind:: note] [actor:: board] [recorded:: ${day}] [id:: ${day.replaceAll("-", "")}]`;

const seedOverview = async (day: string, dueOn: string) => {
  await writeCommunityAndManager(AW);
  const recent = recorded(offsetDay(day, -2), "Neue Rückmeldung im Verlauf.");
  const old = recorded(offsetDay(day, -7), "Älterer Eintrag außerhalb des Zeitfensters.");
  await writeNotes([
    [
      MATTER_PATH,
      `${matterFixtureNote("matter", {
        id: MATTER,
        number: 1,
        community_id: AW.id,
        kind: "manager_promise",
        topic: "Beleuchtung",
        outcome: "Beleuchtung im Treppenhaus reparieren",
        responsible_id: MANAGER,
        due_on: dueOn,
        due_kind: "promise",
        due_checked: "confirmed",
        status: "open",
        source: "Portal",
        next_step: "Zeitpunkt klären",
      })}\n## Verlauf\n\n${old}\n${recent}\n`,
    ],
    [
      SOURCE_PATH,
      `${matterFixtureNote("source", {
        id: SOURCE,
        subject: "Nachricht im Portal",
        kind: "portal",
        community_id: AW.id,
        matter_ids: [MATTER],
        received_on: day,
        origin: "Verwaltung",
      })}\nDie Unterlagen liegen im Portal bereit.\n`,
    ],
  ]);
};

const root = () => browser.$(ROOT);
const control = (name: string) => root().$(`[data-testid="overview-${name}"]`);
const caseRow = () => root().$(`[data-testid=overview-matter][data-matter-id="${MATTER}"]`);

describe("checking urgency between working days (PBI-24)", function () {
  it("shows recorded history and a linked portal gap, then saves a deliberate deferral and portal review", async function () {
    const today = berlinToday();
    const next = nextMonday(today);
    await installConsoleSpy();
    await seedOverview(today, next);
    await openView();
    await openFrameScreen("Lage", "overview-screen");

    await expect(control("no-handover")).toBeDisplayed();
    await control("next-week").waitForDisplayed();
    await expect(control("next-week")).toHaveText(expect.stringContaining(next));
    const activity = control("activity");
    await activity.waitForDisplayed();
    await expect(activity).toHaveText(expect.stringContaining("Neue Rückmeldung im Verlauf."));
    await expect(control("screen")).not.toHaveText(expect.stringContaining("Älterer Eintrag"));
    await expect(caseRow().$("[data-testid=overview-deadline]")).toHaveText(
      expect.stringContaining(next),
    );
    await expect(control("portal-gap")).toHaveText(expect.stringContaining("Nachricht im Portal"));

    await caseRow().$("[data-testid=overview-urgency-open]").click();
    await control("urgency-mode").waitForDisplayed();
    await control("urgency-mode").selectByAttribute("value", "deferred");
    await control("urgency-note").setValue("Zwischenstand liegt zur Prüfung vor.");
    await control("urgency-save").click();
    await expect(control("urgency-save")).not.toExist();
    await expect(caseRow().$("[data-testid=overview-deadline]")).toHaveText(
      expect.stringContaining(next),
    );
    const matter = (await fileText(MATTER_PATH)) ?? "";
    expect(matter).toContain("urgency: deferred");
    expect(matter).toContain(`due_on: ${next}`);
    expect(matter).toContain("status: open");

    await control("portal-review").click();
    await control("portal-preview").waitForDisplayed();
    await expect(control("portal-preview")).toHaveText(
      expect.stringContaining("Die Unterlagen liegen im Portal bereit."),
    );
    await control("portal-confirm").click();
    await expect(control("portal-gap")).not.toExist();
    const source = (await fileText(SOURCE_PATH)) ?? "";
    expect(source).toContain(`portal_reviewed_on: ${today}`);
    expect(source).toContain(MATTER);
    expect(source).toContain("Die Unterlagen liegen im Portal bereit.");

    await openFrameScreen(de.week.route, "week-screen");
    await expect(root().$("[data-testid=week-screen]")).toHaveText(
      expect.stringContaining("Beleuchtung im Treppenhaus reparieren"),
    );
    expect(await pluginProblems()).toEqual([]);
  });
});
