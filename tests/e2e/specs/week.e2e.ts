import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { community, filesIn, fileText, writeNote } from "../communities";
import { MANAGER, writeCommunityAndManager } from "../matters";
import { ROOT, installConsoleSpy, openFrameScreen, openView, pluginProblems } from "../support";
import { de } from "../texts";

const AW = community(1, { name: "Ahornweg", short_code: "AW" });
const lines = (...parts: string[]) => [...parts, ""].join("\n");

/** The first day of this week, weeks starting on Monday, in the machine's local time. */
const monday = () => {
  const now = new Date();
  const back = (now.getDay() + 6) % 7;
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
};

/**
 * PBI-13: the week view computes the briefing from the vault when it opens, in real Obsidian, and
 * saves the edited text as the week note of this week.
 */
describe("week", function () {
  it("opens the week with an overdue matter in the briefing and the deadlines", async function () {
    await installConsoleSpy();
    await writeCommunityAndManager(AW);
    await writeNote(
      "WEG Manager/Vorgänge/Lampe ersetzt.md",
      lines(
        "---",
        "schema: weg-manager.matter/v1",
        "id: matter-00000000-0000-4000-8000-000000000001",
        "number: 5",
        `community_id: ${AW.id}`,
        "kind: manager_promise",
        "topic: Beleuchtung",
        "outcome: Lampe ersetzt",
        `responsible_id: ${MANAGER}`,
        "due_on: 2026-01-05",
        "status: open",
        "source: Mail",
        "next_step: Nachfragen",
        "---",
      ),
    );
    await openView();
    const root = browser.$(ROOT);
    await openFrameScreen(de.week.route, "week-screen");
    await expect(root.$("[data-testid=week-title]")).toHaveText(de.week.screen.title(monday()));
    await expect(root.$("[data-testid=briefing-sentences]")).toHaveText(
      expect.stringContaining(de.week.briefing.sentences.overdue(1, "AW 005")),
    );
    await expect(root.$("[data-testid=week-deadline]")).toHaveText(
      expect.stringContaining("Lampe ersetzt"),
    );
    await expect(root.$("[data-testid=week-computed]")).toHaveText(
      expect.stringContaining("beim Öffnen berechnet"),
    );
    // PBI-14: an overdue matter is an urgent decision on top of the budget.
    await expect(root.$("[data-testid=decision-urgent]")).toHaveText(
      expect.stringContaining("AW 005 Lampe ersetzt"),
    );
    await expect(root.$("[data-testid=decisions-budget]")).toHaveText(
      de.week.decisions.budget(0, 7),
    );
  });

  it("saves the edited briefing as this week's note", async function () {
    const root = browser.$(ROOT);
    await root.$("[data-testid=briefing-edit]").click();
    await root.$("[data-testid=briefing-text]").setValue("Lampe klären.");
    await root.$("[data-testid=briefing-save]").click();
    await expect(root.$("[data-testid=briefing-saved]")).toHaveText(
      expect.stringContaining("Lampe klären."),
    );
    const path = `WEG Manager/Wochen/${monday()}.md`;
    await browser.waitUntil(async () => ((await fileText(path)) ?? "").includes("Lampe klären."));
    const text = (await fileText(path)) ?? "";
    expect(text).toContain("schema: weg-manager.week/v1\n");
    expect(text).toContain(`week_of: ${monday()}\n`);
  });

  it("saves one decision option and reopens the same card for the urgent matter", async function () {
    const root = browser.$(ROOT);
    const review = root.$("[data-testid=decision-urgent] [data-testid=decision-review]");
    await review.click();
    const field = (name: string) => root.$(`[data-testid="decision-card-${name}"]`);
    await expect(field("context")).toHaveValue(expect.stringContaining("Lampe ersetzt"));
    await expect(field("draft")).toHaveValue("Nachfragen");
    await field("option_1_label").setValue("Termin erfragen");
    await field("option_1_consequences").setValue("Die Begehung kann geplant werden.");
    await field("draft").setValue("Wann kann die Begehung stattfinden?");
    await field("save").click();
    await expect(field("form")).not.toExist();
    await expect(review).toBeFocused();

    const path = "WEG Manager/Entscheidungskarten/Lampe ersetzt.md";
    const saved = (await fileText(path)) ?? "";
    expect(saved).toContain("schema: weg-manager.decision-card/v1\n");
    expect(saved).toContain("matter-00000000-0000-4000-8000-000000000001");
    expect(saved).toContain("option_1_consequences: Die Begehung kann geplant werden.");

    await review.click();
    await expect(field("option_1_label")).toHaveValue("Termin erfragen");
    await expect(field("draft")).toHaveValue("Wann kann die Begehung stattfinden?");
    await field("draft").setValue("Bitte bestätige den Termin.");
    await field("save").click();
    await expect(field("form")).not.toExist();
    const updated = (await fileText(path)) ?? "";
    expect(updated).toContain("draft: Bitte bestätige den Termin.");
    expect(updated.split("\n").find((line) => line.startsWith("id: "))).toBe(
      saved.split("\n").find((line) => line.startsWith("id: ")),
    );
    const cards = await browser.executeObsidian(({ app }) =>
      app.vault
        .getMarkdownFiles()
        .filter((file) => file.path.startsWith("WEG Manager/Entscheidungskarten/"))
        .map((file) => file.path),
    );
    expect(cards).toEqual([path]);
  });

  it("confirms, reopens and defers a decision while the matter stays open", async function () {
    const root = browser.$(ROOT);
    const control = (name: string) => root.$(`[data-testid="decision-${name}"]`);
    const urgent = root.$("[data-testid=decision-urgent]");
    const history = root.$("[data-testid=decision-history] [data-decision-id]");
    const openReview = async (container: typeof urgent) => {
      const review = container.$("[data-testid=decision-review]");
      await review.waitForDisplayed();
      await expect(review).not.toHaveAttribute("aria-disabled", "true");
      await review.waitForClickable();
      await review.click();
    };
    const card = "WEG Manager/Entscheidungskarten/Lampe ersetzt.md";
    const matter = "WEG Manager/Vorgänge/Lampe ersetzt.md";
    const before = await fileText(matter);
    expect(before).toContain("status: open");
    const nextWeek = new Date(`${monday()}T12:00:00`);
    nextWeek.setDate(nextWeek.getDate() + 7);
    const reviewOn = [
      nextWeek.getFullYear(),
      String(nextWeek.getMonth() + 1).padStart(2, "0"),
      String(nextWeek.getDate()).padStart(2, "0"),
    ].join("-");

    await openReview(urgent);
    await control("choice").waitForDisplayed();
    await expect(control("choice")).toHaveValue("");
    await control("choice").selectByAttribute("value", "option_1");
    await control("context-note").setValue("Zuerst den Termin klären.");
    await control("stage").click();
    await expect(control("stage")).not.toExist();
    expect(await fileText(card)).toContain("status: open");
    await control("confirm-batch").click();
    await expect(control("batch-result")).toBeDisplayed();
    const confirmed = (await fileText(card)) ?? "";
    expect(confirmed).toContain("status: decided");
    expect(confirmed).toContain("choice: option_1");
    expect(confirmed).toContain("note: Zuerst den Termin klären.");
    expect(confirmed).toMatch(/decided_at: ["']?\d{4}-\d{2}-\d{2}T/);

    await expect(history).toHaveText(
      expect.stringContaining(de.week.decisionAction.states.decided),
    );
    await openReview(history);
    await control("reopen").waitForDisplayed();
    await control("reopen").click();
    await expect(control("reopen")).not.toExist();
    expect(await fileText(card)).toContain("status: open");
    expect(await fileText(card)).toContain("choice: option_1");
    await openReview(urgent);
    await control("choice").waitForDisplayed();
    await expect(control("choice")).toHaveValue("");
    await expect(control("review-date")).toHaveValue(reviewOn);
    await control("defer").click();
    await expect(control("defer")).not.toExist();
    const deferred = (await fileText(card)) ?? "";
    expect(deferred).toContain("status: deferred");
    expect(deferred).toContain(`review_on: ${reviewOn}`);
    expect(await fileText(matter)).toBe(before);
  });

  it("previews follow-up for the actual choice and writes a local draft on request", async function () {
    const root = browser.$(ROOT);
    const field = (name: string) => root.$(`[data-testid="decision-follow-up${name}"]`);
    const cardPath = "WEG Manager/Entscheidungskarten/Lampe ersetzt.md";
    const deferred = (await fileText(cardPath)) ?? "";
    expect(deferred).toContain("status: deferred");
    const cardId = deferred.match(/^id: (decision-card-[a-f0-9-]+)$/m)?.[1];
    await writeNote(
      cardPath,
      deferred
        .replace(/^review_on: .*\r?\n/m, "")
        .replace("choice: option_1", "choice: option_2")
        .replace(
          "status: deferred",
          lines(
            "option_2_label: Angebot prüfen",
            "option_2_detail: Bitte lege das Angebot zur Prüfung vor.",
            "option_2_consequences: Die Kosten werden geklärt.",
            "recommendation: option_1",
            "status: decided",
          ).trimEnd(),
        ),
    );
    const history = root.$("[data-testid=decision-history] [data-decision-id]");
    await expect(history).toHaveText(
      expect.stringContaining(de.week.decisionAction.states.decided),
    );
    await history.$("[data-testid=decision-review]").click();
    await field("").click();
    await expect(field("-todo")).toHaveText(expect.stringContaining("Angebot prüfen"));
    await field("-message").click();
    await field("-recipient").selectByAttribute("value", MANAGER);
    await expect(field("-message-body")).toHaveValue("Bitte lege das Angebot zur Prüfung vor.");
    await field("-stage").click();

    const todoFolder = "WEG Manager/To-dos";
    const draftFolder = "WEG Manager/Nachrichtenentwürfe";
    expect(await filesIn(todoFolder)).toEqual([]);
    expect(await filesIn(draftFolder)).toEqual([]);
    await field("-prepare").click();
    await expect(field("-result")).toBeDisplayed();
    const [todo] = await filesIn(todoFolder);
    const [draft] = await filesIn(draftFolder);
    if (todo === undefined || draft === undefined) throw new Error("follow-up notes are missing");
    const todoText = await fileText(todo);
    expect(todoText).toContain(`decision_card_id: ${cardId}`);
    expect(todoText).toContain("decision_choice: option_2");
    const draftText = (await fileText(draft)) ?? "";
    expect(draftText).toContain("schema: weg-manager.message-draft/v1");
    expect(draftText).toContain(`decision_card_id: ${cardId}`);
    expect(draftText).toContain(MANAGER);
    expect(draftText).toContain("Bitte lege das Angebot zur Prüfung vor.");
    expect(draftText).not.toContain("Zuerst den Termin klären.");

    await history.$("[data-testid=decision-review]").click();
    await root.$("[data-testid=decision-withdraw]").click();
    const withdraw = root.$("[data-testid=decision-withdraw-confirm]");
    await withdraw.click();
    await expect(withdraw).not.toExist();
    expect(await fileText(cardPath)).toContain("status: withdrawn");
    expect(await fileText(todo)).toBe(todoText);
    expect(await fileText(draft)).toBe(draftText);
  });

  it("logged no error or warning from the plugin and no uncaught error", async function () {
    expect(await pluginProblems()).toEqual([]);
  });
});
