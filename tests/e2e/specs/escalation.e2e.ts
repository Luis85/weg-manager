import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { community, filesIn, fileText, writeNote, writeNotes } from "../communities";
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
const BUNDLE = "message-bundle-00000000-0000-4000-8000-000000000001";
const RECEIPT = "dispatch-00000000-0000-4000-8000-000000000001";
const MATTER_PATH = "WEG Manager/Vorgänge/Lampe.md";
const RECEIPT_PATH = "WEG Manager/Versandnachweise/Rückfrage.md";
const SOURCE_PATH = "WEG Manager/Quellen/Mail zur Zusage.md";
const ASSIGNMENTS = "WEG Manager/Eskalationszuordnungen";
const DECISIONS = "WEG Manager/Eskalationsentscheidungen";

const escalationSection = () => browser.$(ROOT).$("[data-testid=week-escalation]");
const escalationCard = () => escalationSection().$("[data-testid=escalation-case]");
const field = (name: string) => escalationCard().$(`[data-testid="escalation-${name}"]`);

const clickReady = async (control: ReturnType<typeof field>) => {
  await control.waitForDisplayed();
  await control.scrollIntoView({ block: "center" });
  await control.waitForStable();
  await expect(control).not.toHaveAttribute("aria-disabled", "true");
  await control.waitForClickable();
  await control.click();
};

const checkSources = async () => {
  // The earlier reply date still yields a waiting assessment until the new assignment reaches the view.
  await expect(field("assessment")).not.toExist();
  const check = field("check-sources");
  await clickReady(check);
  await expect(check).toBeSelected();
};

const expectReviewOnly = async (matterBefore: string | null, receiptBefore: string | null) => {
  expect(await fileText(RECEIPT_PATH)).toBe(receiptBefore);
  expect(await fileText(MATTER_PATH)).toBe(matterBefore);
  expect(await filesIn("WEG Manager/Nachrichtenentwürfe")).toEqual([]);
  expect(await filesIn("WEG Manager/To-dos")).toEqual([]);
  expect(await pluginProblems()).toEqual([]);
};

const seedReview = async (today: string) => {
  await writeCommunityAndManager(AW);
  const sentOn = offsetDay(today, -14);
  await writeNotes([
    [
      MATTER_PATH,
      matterFixtureNote("matter", {
        id: MATTER,
        number: 1,
        community_id: AW.id,
        kind: "manager_promise",
        topic: "Beleuchtung",
        outcome: "Lampe ersetzen",
        responsible_id: MANAGER,
        promised_on: offsetDay(today, -21),
        due_on: offsetDay(today, -17),
        due_kind: "promise",
        due_checked: "confirmed",
        status: "open",
        source: "Mail",
        next_step: "Rückfrage prüfen",
      }),
    ],
    [
      RECEIPT_PATH,
      matterFixtureNote("dispatch", {
        id: RECEIPT,
        title: "Rückfrage zur Beleuchtung",
        community_id: AW.id,
        matter_ids: [MATTER],
        message_bundle_id: BUNDLE,
        sent_on: sentOn,
        channel: "mail",
        recipient_id: MANAGER,
        recipient_label: "Verwaltung",
        text: `Bitte beantworte die Rückfrage bis ${offsetDay(today, -1)}.`,
      }),
    ],
    [
      SOURCE_PATH,
      matterFixtureNote("source", {
        id: "source-00000000-0000-4000-8000-000000000001",
        subject: "Mail zur Zusage",
        kind: "mail",
        community_id: AW.id,
        matter_ids: [MATTER],
        received_on: offsetDay(today, -21),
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

    const assign = async (until: string) => {
      await clickReady(field("assign"));
      await field("stage").selectByAttribute("value", "request_reply");
      await field("response-due").setValue(until);
      await clickReady(field("assign-save"));
      await expect(field("assign-save")).not.toExist();
    };

    await expect(escalationSection()).toBeDisplayed();
    await expect(escalationCard()).toHaveText(expect.stringContaining("Rückfrage zur Beleuchtung"));
    await expect(escalationCard()).toHaveText(expect.stringContaining("Mail zur Zusage"));
    expect(await filesIn(ASSIGNMENTS)).toEqual([]);

    const tomorrow = offsetDay(today, 1);
    await assign(tomorrow);
    const [path] = await filesIn(ASSIGNMENTS);
    if (path === undefined) throw new Error("escalation assignment note is missing");
    expect(await fileText(path)).toContain(`response_due_on: ${tomorrow}`);
    await field("assessment").waitForDisplayed();
    await expect(field("assessment")).toHaveText(expect.stringContaining(tomorrow));
    await expect(field("proposal")).not.toExist();

    const yesterday = offsetDay(today, -1);
    await assign(yesterday);
    await expect(field("check-sources")).toBeDisplayed();
    await expect(field("proposal")).not.toExist();
    await checkSources();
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
    await checkSources();
    await expect(field("proposal")).toBeDisplayed();

    await openFrameScreen(de.matters.route, "matters-screen");
    await openFrameScreen(de.week.route, "week-screen");
    await expect(field("check-sources")).toBeDisplayed();
    await expect(field("proposal")).not.toExist();
    expect(await filesIn(ASSIGNMENTS)).toEqual([path]);
    expect(await fileText(path)).toBe(saved);
    await expectReviewOnly(matterBefore, receiptBefore);
  });

  it("persists a weekly approval, rechecks changed evidence and pauses without hiding the critical date", async function () {
    const today = berlinToday();
    const matterBefore = await fileText(MATTER_PATH);
    const receiptBefore = await fileText(RECEIPT_PATH);
    const dueOn = matterBefore?.match(/^due_on: (\d{4}-\d{2}-\d{2})$/m)?.[1];
    if (dueOn === undefined) throw new Error("matter due date is missing");
    const originalSource = await fileText(SOURCE_PATH);
    if (originalSource === null) throw new Error("escalation source note is missing");

    await checkSources();
    const selectApproval = field("select-approval");
    await clickReady(selectApproval);
    await expect(selectApproval).toBeSelected();
    await clickReady(escalationSection().$("[data-testid=escalation-approve-group]"));
    await field("approval").waitForDisplayed();

    const [approvalPath] = await filesIn(DECISIONS);
    if (approvalPath === undefined) throw new Error("weekly approval note is missing");
    const approval = await fileText(approvalPath);
    expect(approval).toContain("schema: weg-manager.escalation-decision/v1");
    expect(approval).toContain("action: weekly_approval");
    expect(approval).toContain(`matter_id: ${MATTER}`);
    expect(approval).toContain("stage: formal_follow_up");

    await writeNote(SOURCE_PATH, `${originalSource}\nHinweis zum Eingangsstand ergänzt.\n`);
    await expect(field("approval-stale")).toBeDisplayed();
    await openFrameScreen(de.matters.route, "matters-screen");
    await openFrameScreen(de.week.route, "week-screen");
    await expect(field("approval-stale")).toBeDisplayed();
    await expect(field("select-approval")).not.toExist();

    await clickReady(field("pause"));
    const resumeOn = offsetDay(today, 7);
    await expect(field("resume-on")).toHaveValue(resumeOn);
    await field("pause-reason").setValue("Weitere Unterlagen prüfen.");
    await clickReady(field("pause-save"));
    await field("paused").waitForDisplayed();
    await expect(field("paused")).toHaveText(expect.stringContaining(resumeOn));
    await expect(field("critical")).toHaveText(expect.stringContaining(dueOn));
    await expect(field("select-approval")).not.toExist();

    const decisions = await filesIn(DECISIONS);
    expect(decisions).toHaveLength(2);
    const pausePath = decisions.find((path) => path !== approvalPath);
    if (pausePath === undefined) throw new Error("escalation pause note is missing");
    const pause = await fileText(pausePath);
    expect(pause).toContain("action: pause");
    expect(pause).toContain(`resume_on: ${resumeOn}`);
    expect(await fileText(approvalPath)).toBe(approval);

    await openFrameScreen(de.matters.route, "matters-screen");
    const root = browser.$(ROOT);
    await root.$("[data-testid=matter-history-toggle]").click();
    const history = root.$("[data-testid=matter-history]");
    await expect(history).toHaveText(expect.stringContaining("Wochenfreigabe"));
    await expect(history).toHaveText(expect.stringContaining("Weitere Unterlagen prüfen."));
    await expectReviewOnly(matterBefore, receiptBefore);
  });
});
