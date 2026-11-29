import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { stringify } from "yaml";
import { community, filesIn, fileText, writeNote, writeNotes } from "../communities";
import { MANAGER, writeCommunityAndManager } from "../matters";
import { ROOT, installConsoleSpy, openFrameScreen, openView, pluginProblems } from "../support";
import { de } from "../texts";

const AW = community(1, { name: "Ahornweg", short_code: "AW" });
const MATTER = "matter-00000000-0000-4000-8000-000000000001";
const BUNDLE = "message-bundle-00000000-0000-4000-8000-000000000001";
const RECEIPT = "dispatch-00000000-0000-4000-8000-000000000001";
const MATTER_PATH = "WEG Manager/Vorgänge/Lampe.md";
const RECEIPT_PATH = "WEG Manager/Versandnachweise/Rückfrage.md";
const SOURCE_PATH = "WEG Manager/Quellen/Mail zur Zusage.md";
const ASSIGNMENTS = "WEG Manager/Eskalationszuordnungen";

const berlinToday = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", dateStyle: "short" }).format();

const dayOffset = (day: string, offset: number) => {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
};

const note = (type: string, fields: Record<string, string | number | string[]>) =>
  `---\n${stringify({ schema: `weg-manager.${type}/v1`, ...fields })}---\n`;

const seedReview = async (today: string) => {
  await writeCommunityAndManager(AW);
  const sentOn = dayOffset(today, -14);
  await writeNotes([
    [
      MATTER_PATH,
      note("matter", {
        id: MATTER,
        number: 1,
        community_id: AW.id,
        kind: "manager_promise",
        topic: "Beleuchtung",
        outcome: "Lampe ersetzen",
        responsible_id: MANAGER,
        promised_on: dayOffset(today, -21),
        due_on: dayOffset(today, -17),
        due_kind: "promise",
        due_checked: "confirmed",
        status: "open",
        source: "Mail",
        next_step: "Rückfrage prüfen",
      }),
    ],
    [
      RECEIPT_PATH,
      note("dispatch", {
        id: RECEIPT,
        title: "Rückfrage zur Beleuchtung",
        community_id: AW.id,
        matter_ids: [MATTER],
        message_bundle_id: BUNDLE,
        sent_on: sentOn,
        channel: "mail",
        recipient_id: MANAGER,
        recipient_label: "Verwaltung",
        text: `Bitte beantworte die Rückfrage bis ${dayOffset(today, -1)}.`,
      }),
    ],
    [
      SOURCE_PATH,
      note("source", {
        id: "source-00000000-0000-4000-8000-000000000001",
        subject: "Mail zur Zusage",
        kind: "mail",
        community_id: AW.id,
        matter_ids: [MATTER],
        received_on: dayOffset(today, -21),
        origin: "Verwaltung",
      }),
    ],
  ]);
};

describe("reviewing an escalation in the week (PBI-21)", function () {
  it("waits through a communicated reply deadline and proposes a step only after checking sources", async function () {
    const today = berlinToday();
    await installConsoleSpy();
    await seedReview(today);
    const receiptBefore = await fileText(RECEIPT_PATH);
    const matterBefore = await fileText(MATTER_PATH);
    await openView();
    await openFrameScreen(de.week.route, "week-screen");

    const section = browser.$(ROOT).$("[data-testid=week-escalation]");
    const card = section.$("[data-testid=escalation-case]");
    const field = (name: string) => card.$(`[data-testid="escalation-${name}"]`);
    const assign = async (until: string) => {
      await field("assign").click();
      await field("stage").selectByAttribute("value", "request_reply");
      await field("response-due").setValue(until);
      await field("assign-save").click();
      await expect(field("assign-save")).not.toExist();
    };

    await expect(section).toBeDisplayed();
    await expect(card).toHaveText(expect.stringContaining("Rückfrage zur Beleuchtung"));
    await expect(card).toHaveText(expect.stringContaining("Mail zur Zusage"));
    expect(await filesIn(ASSIGNMENTS)).toEqual([]);

    const tomorrow = dayOffset(today, 1);
    await assign(tomorrow);
    const [path] = await filesIn(ASSIGNMENTS);
    if (path === undefined) throw new Error("escalation assignment note is missing");
    expect(await fileText(path)).toContain(`response_due_on: ${tomorrow}`);
    await field("assessment").waitForDisplayed();
    await expect(field("assessment")).toHaveText(expect.stringContaining(tomorrow));
    await expect(field("proposal")).not.toExist();

    const yesterday = dayOffset(today, -1);
    await assign(yesterday);
    await expect(field("check-sources")).toBeDisplayed();
    await expect(field("proposal")).not.toExist();
    await field("check-sources").click();
    await field("proposal").waitForDisplayed();
    await expect(field("proposal")).toHaveText(expect.stringContaining("Förmlich nachfassen"));
    const saved = await fileText(path);
    expect(saved).toContain("schema: weg-manager.escalation-assignment/v1");
    expect(saved).toContain(`dispatch_id: ${RECEIPT}`);
    expect(saved).toContain(`response_due_on: ${yesterday}`);

    const source = await fileText(SOURCE_PATH);
    if (source === null) throw new Error("escalation source note is missing");
    await writeNote(SOURCE_PATH, `${source}\nEingangsvermerk ergänzt.\n`);
    await expect(field("proposal")).not.toExist();
    await field("check-sources").click();
    await expect(field("proposal")).toBeDisplayed();

    await openFrameScreen(de.matters.route, "matters-screen");
    await openFrameScreen(de.week.route, "week-screen");
    await expect(field("check-sources")).toBeDisplayed();
    await expect(field("proposal")).not.toExist();
    expect(await filesIn(ASSIGNMENTS)).toEqual([path]);
    expect(await fileText(path)).toBe(saved);
    expect(await fileText(RECEIPT_PATH)).toBe(receiptBefore);
    expect(await fileText(MATTER_PATH)).toBe(matterBefore);
    expect(await filesIn("WEG Manager/Nachrichtenentwürfe")).toEqual([]);
    expect(await filesIn("WEG Manager/To-dos")).toEqual([]);
    expect(await pluginProblems()).toEqual([]);
  });
});
