import { browser, expect } from "@wdio/globals";
import { before, describe, it } from "mocha";
import { community, fileText, writeNotes } from "../communities";
import {
  MANAGER,
  berlinToday,
  matterFixtureNote,
  offsetDay,
  writeCommunityAndManager,
} from "../matters";
import { ROOT, openFrameScreen, openView, sizePluginPane } from "../support";
import { de } from "../texts";

const COMMUNITY = community(1);
const MATTER = "matter-00000000-0000-4000-8000-000000000001";
const CARD_PATH = "WEG Manager/Entscheidungskarten/Beleuchtung.md";
const TITLE = "TreppenhausbeleuchtungsangebotMitDerVerwaltungPrüfen".repeat(2);
const OPTION = "Termin zur Begehung klären";
const CONTEXT = "Das Angebot für die Beleuchtung liegt vor.";
const FOCUS = "VerwaltungsportalUnterlagenZurTreppenhausbeleuchtung".repeat(2);

const seed = async () => {
  await writeCommunityAndManager(COMMUNITY);
  await writeNotes([
    [
      "WEG Manager/Vorgänge/Beleuchtung.md",
      matterFixtureNote("matter", {
        id: MATTER,
        number: 1,
        community_id: COMMUNITY.id,
        kind: "manager_promise",
        topic: "Treppenhaus",
        outcome: "Beleuchtung reparieren",
        responsible_id: MANAGER,
        status: "open",
        due_on: offsetDay(berlinToday(), -1),
        due_kind: "promise",
        due_checked: "confirmed",
        source: "Mail",
        next_step: "Termin klären",
      }),
    ],
    [
      CARD_PATH,
      matterFixtureNote("decision-card", {
        id: "decision-card-00000000-0000-4000-8000-000000000001",
        title: TITLE,
        community_id: COMMUNITY.id,
        matter_ids: [MATTER],
        status: "open",
        option_1_label: OPTION,
        option_1_consequences: "Die Verwaltung kennt den nächsten Schritt.",
      }),
    ],
  ]);
};

const control = (name: string) => browser.$(ROOT).$(`[data-testid="${name}"]`);

const openNarrowWeek = async (width: number) => {
  await openView();
  await openFrameScreen(de.week.route, "week-screen");
  await sizePluginPane(width);
  expect(await browser.$(ROOT).getSize("width")).toBe(width);
};

const narrowSheet = async (field: string, width: number) => {
  const anchor = browser.$(`[data-testid="${field}"]`);
  await anchor.waitForDisplayed();
  const actualWidth = await browser.execute(
    (id, size) => {
      const sheet = document
        .querySelector(`[data-testid="${id}"]`)
        ?.closest<HTMLElement>('[role="dialog"]');
      sheet?.style.setProperty("max-width", `${size}px`);
      return sheet?.clientWidth;
    },
    field,
    width,
  );
  expect(actualWidth).toBe(width);
};

const horizontalOverflow = (id: string) =>
  browser.execute((testId) => {
    const view = document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
    return view === null ? -1 : view.scrollWidth - view.clientWidth;
  }, id);

const touchAction = async (name: string) => {
  const action = control(name);
  await action.waitForDisplayed();
  const { width, height } = await action.getSize();
  expect({ id: name, width: width >= 44, height: height >= 44 }).toEqual({
    id: name,
    width: true,
    height: true,
  });
  await action.scrollIntoView({ block: "center" });
  await action.waitForClickable();
  await action.click();
};

describe("mobile week (PBI-33)", () => {
  before(seed);

  it("chooses, stages and confirms a decision at 390 CSS pixels", async () => {
    await openNarrowWeek(390);
    await touchAction("decision-review");
    await narrowSheet("decision-choice", 390);
    await control("decision-choice").selectByAttribute("value", "option_1");
    await control("decision-context-note").setValue(CONTEXT);
    await touchAction("decision-stage");
    await expect(control("decision-action-panel")).not.toExist();
    expect(await horizontalOverflow("week-screen")).toBe(0);
    await touchAction("decision-confirm-batch");
    await expect(control("decision-batch-result")).toHaveAttribute("data-outcome", "confirmed");
    const note = (await fileText(CARD_PATH)) ?? "";
    expect(note).toContain("status: decided");
    expect(note).toContain("choice: option_1");
    expect(note).toContain(CONTEXT);
  });

  it("confirms a handover and reads long focus text at 320 CSS pixels", async () => {
    await openNarrowWeek(320);
    await touchAction("handover-open");
    await narrowSheet("handover-add-focus", 320);
    await touchAction("handover-add-focus");
    await control("handover-focus-matter").selectByAttribute("value", MATTER);
    await control("handover-focus-text").setValue(FOCUS);
    await control("handover-context").setValue(CONTEXT);
    await touchAction("handover-confirm");
    await expect(control("handover-form")).not.toExist();
    await expect(control("last-handover")).toHaveText(expect.stringContaining(FOCUS));
    expect(await horizontalOverflow("last-handover")).toBe(0);
  });

  it("keeps the weekly note readable and saves it at 390 CSS pixels", async () => {
    await openNarrowWeek(390);
    await touchAction("briefing-edit");
    const text = control("briefing-text");
    await text.waitForDisplayed();
    const size = (await text.getCSSProperty("font-size")).value;
    expect(Number.parseFloat(size ?? "")).toBeGreaterThanOrEqual(16);
    await text.setValue(CONTEXT);
    await touchAction("briefing-save");
    await expect(control("briefing-saved")).toHaveText(expect.stringContaining(CONTEXT));
  });
});
