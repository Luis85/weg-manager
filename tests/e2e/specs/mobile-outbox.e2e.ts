import { browser, expect } from "@wdio/globals";
import { before, describe, it } from "mocha";
import { community, filesIn, writeNotes } from "../communities";
import { MANAGER, matterFixtureNote, writeCommunityAndManager } from "../matters";
import {
  ROOT,
  captureClipboardWrites,
  clipboardWrites,
  openFrameScreen,
  openView,
  sizePluginPane,
} from "../support";
import { de } from "../texts";

const COMMUNITY = community(1);
const MATTER = "matter-00000000-0000-4000-8000-000000000001";
const CARD = "decision-card-00000000-0000-4000-8000-000000000001";
const DRAFT = "message-draft-00000000-0000-4000-8000-000000000001";
const CONFIRMED_AT = "2026-11-29T10:00:00.000Z";
const RECIPIENT = "Gebaeudeverwaltungsdienst".repeat(4);
const BODY = `${"Wartungsprotokoll".repeat(14)}\nDer Prüfzeitraum steht fest.`;

const seedReview = async () => {
  await writeCommunityAndManager(COMMUNITY);
  await writeNotes([
    [
      "WEG Manager/Kontakte/Verwaltung.md",
      matterFixtureNote("contact", {
        id: MANAGER,
        name: RECIPIENT,
        kind: "company",
        roles: [`${COMMUNITY.id}:manager`],
      }),
    ],
    [
      "WEG Manager/Vorgänge/Dach.md",
      matterFixtureNote("matter", {
        id: MATTER,
        number: 1,
        community_id: COMMUNITY.id,
        kind: "manager_promise",
        topic: "Dach",
        outcome: "Termin zur Wartung festlegen",
        responsible_id: MANAGER,
        status: "open",
        source: "Beleg",
        next_step: "Termin erfragen",
      }),
    ],
    [
      "WEG Manager/Entscheidungskarten/Dach.md",
      matterFixtureNote("decision-card", {
        id: CARD,
        title: "Dach",
        community_id: COMMUNITY.id,
        matter_ids: [MATTER],
        option_1_label: "Termin erfragen",
        option_1_consequences: "Der Sachstand ist geklärt.",
        choice: "option_1",
        decided_at: CONFIRMED_AT,
        confirmation_revision: 1,
        status: "decided",
      }),
    ],
    [
      "WEG Manager/Nachrichtenentwürfe/Dach.md",
      matterFixtureNote("message-draft", {
        id: DRAFT,
        title: "Dach",
        community_id: COMMUNITY.id,
        matter_ids: [MATTER],
        decision_card_id: CARD,
        decision_choice: "option_1",
        decision_confirmed_at: CONFIRMED_AT,
        decision_revision: 1,
        recipient_ids: [MANAGER],
      }) + BODY,
    ],
    [
      "WEG Manager/Nachrichtenbündel/Terminanfrage.md",
      matterFixtureNote("message-bundle", {
        id: "message-bundle-00000000-0000-4000-8000-000000000001",
        title: "Terminanfrage",
        community_id: COMMUNITY.id,
        recipient_id: MANAGER,
        draft_ids: [DRAFT],
        matter_ids: [MATTER],
        language: "de",
      }) + BODY,
    ],
    [
      "WEG Manager/Eigentümerinformationen/Wartung.md",
      matterFixtureNote("owner-information", {
        id: "owner-information-00000000-0000-4000-8000-000000000001",
        title: "Wartung",
        community_id: COMMUNITY.id,
        matter_ids: [MATTER],
        facts: "Die Arbeiten finden am Montag statt.",
        text_de: BODY,
        text_en: "The service starts on Monday.",
      }),
    ],
  ]);
};

const control = (id: string) => browser.$(ROOT).$(`[data-testid="${id}"]`);

const clippedPreview = (id: string) =>
  browser.execute(
    (selector, testId) => {
      const root = document.querySelector(selector);
      const preview = root?.querySelector(`[data-testid="${testId}"]`);
      if (!root || !preview) throw new Error("Review preview is missing.");
      const pane = root.getBoundingClientRect();
      return [...preview.querySelectorAll("dd, pre")].flatMap((element) => {
        const { left, right } = element.getBoundingClientRect();
        return left < pane.left - 1 || right > pane.right + 1
          ? [{ tag: element.tagName, right: Math.round(right - pane.right) }]
          : [];
      });
    },
    ROOT,
    id,
  );

describe("mobile outbox review (PBI-33)", () => {
  before(seedReview);

  it("shows a long recipient and a reviewed draft in a narrow pane and copies the original text", async () => {
    await captureClipboardWrites();
    await openView();
    await openFrameScreen(de.outbox.route, "outbox-screen");
    const open = control("outbox-bundle-open");
    await open.waitForDisplayed();
    await open.click();
    const preview = control("outbox-bundle-preview");
    const copy = control("outbox-bundle-copy");
    await preview.waitForDisplayed();
    await expect(preview).toHaveText(expect.stringContaining(RECIPIENT));
    for (const width of [390, 320]) {
      await sizePluginPane(width, 360);
      expect(await clippedPreview("outbox-bundle-preview")).toEqual([]);
      expect(await control("outbox-build").getSize("height")).toBeGreaterThanOrEqual(44);
      expect(await open.getSize("height")).toBeGreaterThanOrEqual(44);
      expect(await copy.getSize("height")).toBeGreaterThanOrEqual(44);
    }
    await copy.scrollIntoView({ block: "center" });
    await copy.waitForClickable();
    await copy.click();
    await browser.waitUntil(async () => (await clipboardWrites()).length > 0);
    expect(await clipboardWrites()).toEqual([BODY]);
  });

  it("stacks both owner editions and keeps their separate review controls available", async () => {
    await openView();
    await openFrameScreen(de.outbox.route, "outbox-screen");
    const open = control("outbox-owner-open");
    await open.scrollIntoView({ block: "center" });
    await open.waitForClickable();
    await open.click();
    const german = control("outbox-owner-preview-de");
    const english = control("outbox-owner-preview-en");
    await german.waitForDisplayed();
    await english.waitForDisplayed();
    await sizePluginPane(390, 360);
    expect(await german.getLocation("x")).toBe(await english.getLocation("x"));
    const review = control("outbox-owner-review-de");
    expect(await review.getSize("height")).toBeGreaterThanOrEqual(44);
    await review.scrollIntoView({ block: "center" });
    await review.waitForClickable();
    await review.click();
    await expect(control("outbox-owner-review-status-de")).toHaveText(de.outbox.owner.reviewed);
    await expect(control("outbox-owner-copy-de")).toHaveAttribute("aria-disabled", "true");
    await expect(control("outbox-owner-copy-en")).toHaveAttribute("aria-disabled", "true");
  });

  it("keeps the recipient-specific preview and explicit confirmation reachable in a short pane", async () => {
    await openView();
    await openFrameScreen(de.matters.route, "matters-screen");
    await control("matter-history-toggle").waitForDisplayed();
    await control("matter-history-toggle").click();
    await control("matter-output-open").waitForDisplayed();
    await control("matter-output-open").click();
    const recipient = control("output-recipient");
    await recipient.waitForDisplayed();
    await recipient.selectByAttribute("value", `manager:${MANAGER}`);
    const status = browser
      .$(ROOT)
      .$(`[data-testid="output-section-choice"][value="${MATTER}/status"]`);
    await status.waitForDisplayed();
    await status.click();
    const review = control("output-render-preview");
    await review.scrollIntoView({ block: "center" });
    await review.waitForClickable();
    await review.click();
    await control("output-preview-body").waitForDisplayed();
    await expect(control("output-preview")).toHaveText(expect.stringContaining(RECIPIENT));
    await expect(control("output-preview-body")).not.toHaveText(
      expect.stringContaining("Termin erfragen"),
    );
    const save = control("output-save");
    await expect(save).toHaveAttribute("aria-disabled", "true");
    for (const width of [390, 320]) {
      await sizePluginPane(width, 360);
      expect(await clippedPreview("output-preview")).toEqual([]);
      expect(await status.parentElement().getSize("height")).toBeGreaterThanOrEqual(44);
      expect(await review.getSize("height")).toBeGreaterThanOrEqual(44);
      expect(await save.getSize("height")).toBeGreaterThanOrEqual(44);
    }
    const confirm = control("output-confirm").parentElement();
    expect(await confirm.getSize("height")).toBeGreaterThanOrEqual(44);
    await confirm.scrollIntoView({ block: "center" });
    await confirm.waitForClickable();
    await confirm.click();
    await save.scrollIntoView({ block: "center" });
    await save.waitForClickable();
    await expect(save).not.toHaveAttribute("aria-disabled", "true");
    expect(await filesIn("WEG Manager/Ausgabestände")).toEqual([]);
  });
});
