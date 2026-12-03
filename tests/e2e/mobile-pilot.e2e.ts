import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { originalClassificationHistory } from "../support/matters/classification";
import { community, filesIn, fileText, writeNotes } from "./communities";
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
const DECISION = "decision-card-00000000-0000-4000-8000-000000000001";
const ORIGINAL_NAME = "Original der Portalnachricht.md";
const ORIGINAL = `WEG Manager/Quellen/${ORIGINAL_NAME}`;
const PRIVATE_ORIGINAL = "WEG Manager/Quellen/Interne Aufnahme.png";
const SOURCE_PATH = "WEG Manager/Quellen/Portalnachricht.md";
const SUBJECT = "Nachricht zur Treppenhausbeleuchtung";
const UPDATE = "Die Verwaltung hat einen Termin angekündigt.";
const OUTCOME = "Beleuchtung reparieren";
const MATTER_PATH = "WEG Manager/Vorgänge/Treppenhaus.md";
const DECISION_PATH = "WEG Manager/Entscheidungskarten/Termin klären.md";
const DRAFTS = "WEG Manager/Nachrichtenentwürfe";
const BUNDLES = "WEG Manager/Nachrichtenbündel";
const HANDOVERS = "WEG Manager/Übergaben";
const NOTE = "Der Beirat prüft den Zugang beim nächsten Termin.";
const DECISION_NOTE = "Interne Abwägung zum Zugang";
const DRAFT = "Bitte bestätige den Termin für die Begehung.";
const HANDOVER = "Terminbestätigung in der nächsten Woche prüfen.";
const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

const seed = async (day: string) => {
  await writeCommunityAndManager(COMMUNITY);
  const source = {
    id: "source-00000000-0000-4000-8000-000000000001",
    subject: SUBJECT,
    kind: "portal",
    community_id: COMMUNITY.id,
    matter_ids: [MATTER],
    received_on: day,
    origin: "Verwaltung",
    files: [`[[${ORIGINAL}]]`, `[[${PRIVATE_ORIGINAL}]]`],
  };
  await writeNotes([
    [
      MATTER_PATH,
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
      DECISION_PATH,
      matterFixtureNote("decision-card", {
        id: DECISION,
        title: "Termin klären",
        community_id: COMMUNITY.id,
        matter_ids: [MATTER],
        option_1_label: "Termin bestätigen lassen",
        option_1_detail: DRAFT,
        option_1_consequences: "Die Begehung wird planbar.",
        status: "open",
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
      SOURCE_PATH,
      `${matterFixtureNote("source", {
        ...source,
        classification_history: originalClassificationHistory(
          source,
          PRIVATE_ORIGINAL,
          Buffer.from(PNG, "base64"),
          "private",
        ),
      })}\n${UPDATE}\n`,
    ],
    [ORIGINAL, "Original aus dem Testportal.\n"],
  ]);
  await browser.executeObsidian(
    async ({ app }, path, encoded) => {
      const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
      await app.vault.createBinary(path, bytes.buffer);
    },
    PRIVATE_ORIGINAL,
    PNG,
  );
};

const control = (id: string) => browser.$(ROOT).$(`[data-testid="${id}"]`);

const tap = async (id: string, minimum = 0, root = browser.$(ROOT)) => {
  const button = root.$(`[data-testid="${id}"]`);
  await button.waitForDisplayed();
  await button.scrollIntoView({ block: "center" });
  await expect(button).not.toHaveAttribute("aria-disabled", "true");
  await button.waitForClickable();
  if (minimum > 0) expect(await button.getSize("height")).toBeGreaterThanOrEqual(minimum);
  await button.click();
};

const waitForOriginal = () =>
  browser.waitUntil(() =>
    browser.executeObsidian(
      ({ app }, path) => app.workspace.getActiveFile()?.path === path,
      ORIGINAL,
    ),
  );

const recordMatterNote = async () => {
  await tap("history-add", 44);
  await control("entry-kind").selectByAttribute("value", "note");
  const text = control("entry-text");
  await text.setValue(NOTE);
  await browser.executeObsidian(async ({ app }, path) => {
    const file = app.vault.getFileByPath(path);
    if (file === null) throw new Error("Missing original for the interruption scenario");
    await app.workspace.getLeaf("tab").openFile(file, { active: true });
  }, ORIGINAL);
  await waitForOriginal();
  await openDefaultView();
  await expect(text).toHaveValue(NOTE);
  const unsaved = await fileText(MATTER_PATH);
  expect(unsaved).toContain(OUTCOME);
  expect(unsaved).not.toContain(NOTE);
  await tap("entry-save", 44);
  await expect(control("entry-form")).not.toExist();
  await expect(control("matter-history")).toHaveText(expect.stringContaining(NOTE));
};

const decideAndPrepareDraft = async () => {
  await openFrameScreen(de.week.route, "week-screen");
  const proposal = control("week-decisions").$(`[data-card-key="id:${MATTER}"]`);
  await tap("decision-review", 44, proposal);
  await control("decision-choice").selectByAttribute("value", "option_1");
  await control("decision-context-note").setValue(DECISION_NOTE);
  await tap("decision-stage", 44);
  await expect(control("decision-stage")).not.toExist();
  expect(await fileText(DECISION_PATH)).toContain("status: open");
  await tap("decision-confirm-batch", 44);
  await control("decision-batch-result").waitForDisplayed();
  expect(await fileText(DECISION_PATH)).toContain(`note: ${DECISION_NOTE}`);

  const confirmed = control("decision-history").$(`[data-decision-id="${DECISION}"]`);
  await tap("decision-review", 44, confirmed);
  await tap("decision-follow-up");
  await tap("decision-follow-up-message");
  await control("decision-follow-up-recipient").selectByAttribute("value", MANAGER);
  await expect(control("decision-follow-up-message-body")).toHaveValue(DRAFT);
  await tap("decision-follow-up-stage", 44);
  expect(await filesIn(DRAFTS)).toEqual([]);
  await tap("decision-follow-up-prepare", 44);
  await control("decision-follow-up-result").waitForDisplayed();
};

const reviewDraft = async () => {
  await openFrameScreen(de.outbox.route, "outbox-screen");
  await tap("outbox-build", 44);
  await control("outbox-occasion").setValue("Rückfrage zum angekündigten Termin");
  await tap("outbox-bundle-render-preview", 44);
  const body = control("outbox-bundle-preview-body");
  await body.waitForDisplayed();
  await expect(control("outbox-bundle-preview")).toHaveText(expect.stringContaining("Verwaltung"));
  await expect(body).toHaveText(expect.stringContaining(DRAFT));
  await expect(body).not.toHaveText(expect.stringContaining(DECISION_NOTE));
  await expect(body).not.toHaveText(expect.stringContaining(NOTE));
  const privateChoice = browser
    .$(ROOT)
    .$(`[data-testid="outbox-attachment-choice"][value="${PRIVATE_ORIGINAL}"]`);
  await expect(control("outbox-attachment-disclosure")).toHaveText(
    de.outbox.disclosureReasons.private,
  );
  const label = privateChoice.parentElement();
  expect(await label.getSize("height")).toBeGreaterThanOrEqual(44);
  await label.scrollIntoView({ block: "center" });
  await label.click();
  await expect(privateChoice).toBeSelected();
  await expect(control("outbox-bundle-preview")).toHaveText(
    expect.stringContaining(de.outbox.noEligibleAttachments),
  );
  await expect(control("outbox-bundle-preview-attachments")).not.toExist();
  await label.click();
  await expect(privateChoice).not.toBeSelected();
  await tap("outbox-bundle-save", 44);
  await control("outbox-bundle").waitForDisplayed();
  expect(await filesIn("WEG Manager/Versandnachweise")).toEqual([]);
};

const confirmHandover = async () => {
  await openFrameScreen(de.week.route, "week-screen");
  await tap("handover-open", 44);
  await tap("handover-add-focus", 44);
  await control("handover-focus-matter").selectByAttribute("value", MATTER);
  await control("handover-focus-text").setValue("Begehung nachhalten");
  await control("handover-context").setValue(HANDOVER);
  await tap("handover-confirm", 44);
  await expect(control("handover-form")).not.toExist();
  await expect(control("last-handover")).toHaveText(expect.stringContaining(HANDOVER));
};

const verifyAfterRestart = async (day: string) => {
  await browser.reloadObsidian();
  expect(await fileText(MATTER_PATH)).toContain(NOTE);
  expect(await fileText(SOURCE_PATH)).toContain(`portal_reviewed_on: ${day}`);
  const decision = await fileText(DECISION_PATH);
  expect(decision).toContain("status: decided");
  expect(decision).toContain("choice: option_1");
  const [draft] = await filesIn(DRAFTS);
  const [bundle] = await filesIn(BUNDLES);
  const [handover] = await filesIn(HANDOVERS);
  if (draft === undefined || bundle === undefined || handover === undefined) {
    throw new Error("Missing weekly records");
  }
  expect(await fileText(draft)).toContain(DRAFT);
  const reviewed = await fileText(bundle);
  expect(reviewed).toContain(DRAFT);
  expect(reviewed).toContain(`recipient_id: ${MANAGER}`);
  expect(reviewed).not.toContain(PRIVATE_ORIGINAL);
  expect(await fileText(handover)).toContain(HANDOVER);
  await openDefaultView();
  await openFrameScreen(de.week.route, "week-screen");
  await expect(control("decision-history")).toHaveText(
    expect.stringContaining(de.week.decisionAction.states.decided),
  );
  await expect(control("last-handover")).toHaveText(expect.stringContaining(HANDOVER));
};

describe("mobile pilot (PBI-33)", () => {
  it("completes the manually reviewed week in Obsidian's mobile emulation", async () => {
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
    const original = card.$(
      `[data-testid=source-open][aria-label="${de.matters.sources.openFileLabel(ORIGINAL_NAME)}"]`,
    );
    await original.waitForDisplayed();
    await original.click();
    await waitForOriginal();

    await openDefaultView();
    await root.$("[data-testid=matters-screen]").waitForDisplayed();
    await recordMatterNote();
    await root.$(`button[aria-label="${de.shell.frame.back}"]`).click();
    await root.$("[data-testid=overview-screen]").waitForDisplayed();
    await expect(matter.$("[data-testid=overview-open-matter]")).toBeFocused();
    await decideAndPrepareDraft();
    await reviewDraft();
    await confirmHandover();
    expect(await pluginProblems()).toEqual([]);
    await verifyAfterRestart(today);
  });
});
