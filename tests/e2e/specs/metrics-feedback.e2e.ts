import { browser, expect } from "@wdio/globals";
import { before, describe, it } from "mocha";
import { community, filesIn, fileText, openSection, writeNote } from "../communities";
import {
  berlinToday,
  MANAGER,
  matterFixtureNote,
  offsetDay,
  writeCommunityAndManager,
} from "../matters";
import {
  ROOT,
  captureClipboardWrites,
  clipboardWrites,
  installConsoleSpy,
  openFrameScreen,
  openView,
  pluginProblems,
} from "../support";
import { de } from "../texts";

const COMMUNITY = community(1, { short_code: "TG", name: "Testgemeinschaft" });
const CURRENT = "matter-00000000-0000-4000-8000-000000000001";
const OPEN = "matter-00000000-0000-4000-8000-000000000002";
const FEEDBACK = "WEG Manager/Produktfeedback";
const day = berlinToday();
const privateObservation = "Interner Beobachtungstext zur Wochenarbeit";
const reviewedCopy = "Beim Wechsel zur Woche fehlen die vorigen Angaben.";
const sentLink = "https://example.test/feedback/1";
const control = (id: string) => browser.$(ROOT).$(`[data-testid="${id}"]`);

const event = (id: string, offset: number, kind: string, text: string, source: string) =>
  `- ${offsetDay(day, offset)} ${text} [kind:: ${kind}] [actor:: board] [source:: ${source}] [recorded:: ${day}] [id:: ${id}]`;

const seedMatter = async (id: string, number: number, outcome: string, history: string[]) =>
  writeNote(
    `WEG Manager/Vorgänge/${outcome}.md`,
    matterFixtureNote("matter", {
      id,
      community_id: COMMUNITY.id,
      number,
      kind: "manager_promise",
      topic: "Beleuchtung",
      outcome,
      responsible_id: MANAGER,
      status: "open",
      source: "Beleg",
      next_step: "Sachstand prüfen",
    }) + ["", "## Verlauf", "", ...history, ""].join("\n"),
  );

describe("period analysis and product feedback", function () {
  before(async function () {
    await installConsoleSpy();
    await writeCommunityAndManager(COMMUNITY);
    await seedMatter(CURRENT, 1, "Beleuchtung prüfen", [
      event("aabb0001", -6, "request", "Anfrage zur Beleuchtung", "Brief"),
      event("aabb0002", -5, "acknowledgement", "Eingang bestätigt", "Portal"),
      event("aabb0003", -2, "reply", "Die Verwaltung hat geantwortet", "Antwortmail"),
    ]);
    await seedMatter(OPEN, 2, "Rückfrage offen", [
      event("aabb0004", -4, "request", "Rückfrage zur Montage", "Telefon"),
    ]);
    await openView();
  });

  it("counts completed event pairs by end date and shows open age as of the cutoff", async function () {
    await openFrameScreen(de.overview.route, "overview-screen");
    await control("period-analysis-open").waitForClickable();
    await control("period-analysis-open").click();
    await control("period-analysis-screen").waitForDisplayed();
    await control("period-analysis-community").selectByAttribute("value", COMMUNITY.id);
    await control("period-analysis-start").setValue(offsetDay(day, -3));
    await control("period-analysis-end").setValue(offsetDay(day, -1));
    await control("period-analysis-run").click();
    await control("period-analysis-results").waitForDisplayed();

    const row = (id: string, metric: string) =>
      control("period-analysis-results").$(`[data-analysis-key="${id}-${metric}"]`);
    await expect(row(CURRENT, "reply")).toHaveText(expect.stringContaining("4 Kalendertage"));
    await expect(row(CURRENT, "reply")).toHaveText(expect.stringContaining("Antwortmail"));
    await expect(row(CURRENT, "acknowledgement")).not.toExist();
    await expect(row(OPEN, "reply")).toHaveText(expect.stringContaining("3 Kalendertage"));
    await expect(row(OPEN, "reply")).toHaveText(expect.stringContaining("Offen"));
  });

  it("keeps local feedback and later reviews apart from the approved copy text", async function () {
    await captureClipboardWrites();
    await openFrameScreen(de.shell.frame.settings, "settings-screen");
    await openSection(de.shell.help.title);
    await control("help-open-product-feedback").waitForClickable();
    await control("help-open-product-feedback").click();
    await control("product-feedback-screen").waitForDisplayed();
    await control("feedback-add").click();
    await control("feedback-flow").setValue("Wochenarbeit");
    await control("feedback-observation").setValue(privateObservation);
    await control("feedback-expectation").setValue("Die Angaben bleiben sichtbar.");
    await control("feedback-impact").setValue("Ich muss Angaben nachtragen.");
    await control("feedback-version").setValue("0.4.0");
    await control("feedback-save").click();
    await control("feedback-select").waitForClickable();
    await control("feedback-select").click();

    await control("feedback-reassessment-version").setValue("0.5.0");
    await control("feedback-reassessment-text").setValue("Die Angaben sind jetzt zu sehen.");
    await control("feedback-reassessment-save").click();
    await browser.waitUntil(async () => {
      const [path] = await filesIn(FEEDBACK);
      return path !== undefined && (await fileText(path))?.includes("0.5.0") === true;
    });

    await expect(control("feedback-draft")).toHaveValue("");
    await control("feedback-draft").setValue(reviewedCopy);
    await control("feedback-preview-action").click();
    await expect(control("feedback-preview")).toHaveText(expect.stringContaining(reviewedCopy));
    await expect(control("feedback-copy")).toHaveAttribute("aria-disabled", "true");
    expect(await clipboardWrites()).toEqual([]);
    await control("feedback-approve").click();
    await control("feedback-copy").click();
    await browser.waitUntil(async () => (await clipboardWrites()).length === 1);
    expect(await clipboardWrites()).toEqual([reviewedCopy]);

    await control("feedback-edit").click();
    await control("feedback-external_ref").setValue(sentLink);
    await control("feedback-save").click();
    await expect(control("feedback-form")).not.toExist();
    const [path] = await filesIn(FEEDBACK);
    if (path === undefined) throw new Error("Missing local feedback note.");
    const note = await fileText(path);
    expect(note).toContain(privateObservation);
    expect(note).toContain("Die Angaben sind jetzt zu sehen.");
    expect(note).toContain(sentLink);
    expect(note).not.toContain(reviewedCopy);
    expect(await pluginProblems()).toEqual([]);
  });
});
