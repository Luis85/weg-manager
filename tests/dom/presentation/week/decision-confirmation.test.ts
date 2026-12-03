import { afterEach, describe, expect, it } from "vitest";
import { NoteStore } from "../../../../src/application/notes";
import { openRoute } from "../../../support/communities/screen";
import { AW, matterId, matterNote } from "../../../support/matters/fixture";
import { choose, closeAll, vault } from "../../../support/matters/screen";
import { preloadSurface } from "../../../support/preload";

await preloadSurface({ name: "week" });

afterEach(closeAll);

const TITLE = ["Deckel prüfen", "Licht einschalten"] as const;
const CHOICE = "option_1";
const path = (title: string) => `WEG Manager/Entscheidungskarten/${title}.md`;
const card = (n: number, title: string) => ({
  schema: "weg-manager.decision-card/v1",
  id: `decision-card-00000000-0000-4000-8000-00000000000${n}`,
  title,
  community_id: AW,
  matter_ids: [matterId(n)],
  option_1_label: "Nachfragen",
  option_1_consequences: "Eine Auskunft wird erwartet.",
  option_2_label: "Abwarten",
  option_2_consequences: "Die Frist läuft weiter.",
  recommendation: CHOICE,
  status: "open",
});

const openWeek = async (extra: Record<string, unknown> = {}, filledBudget = false) => {
  const screen = await openRoute({ name: "week" }, "week-screen", {
    seed: (notes) => {
      vault(
        ["Deckel.md", matterNote(1, { outcome: TITLE[0], due_on: "2026-11-27" })],
        ["Licht.md", matterNote(2, { outcome: TITLE[1], due_on: "2026-12-10" })],
      )(notes);
      if (filledBudget) {
        notes.seed(
          "WEG Manager/Vorgänge/Wasser.md",
          matterNote(3, { outcome: "Wasser prüfen", due_on: "2026-12-09" }),
        );
      }
      notes.seed(path(TITLE[0]), card(1, TITLE[0]));
      notes.seed(path(TITLE[1]), { ...card(2, TITLE[1]), ...extra });
    },
    today: "2026-11-26",
    store: {
      initial: { schemaVersion: 1, weekStart: "thursday", weekDecisions: filledBudget ? 1 : 7 },
    },
  });
  await screen.until(() =>
    expect(screen.all("decision-review")).toHaveLength(filledBudget ? 3 : 2),
  );
  return screen;
};

type Screen = Awaited<ReturnType<typeof openWeek>>;

const review = async (screen: Screen, title: string) => {
  const trigger = screen
    .all("decision-review")
    .find((button) => button.getAttribute("aria-label")?.includes(title));
  await screen.click(trigger);
  await screen.until(() => expect(screen.q("decision-action-panel")).toBeDefined());
};

const savedRows = (screen: Screen) =>
  screen.runtime.runPromise(NoteStore.use((store) => store.list));

const saved = async (screen: Screen, title: string) =>
  (await savedRows(screen)).find((record) => record.path === path(title))?.frontmatter;

const stage = async (screen: Screen, title: string, choice: string, note?: string) => {
  await review(screen, title);
  await choose(screen.q("decision-choice"), choice);
  if (note !== undefined) await screen.type("decision-context-note", note);
  await screen.click(screen.q("decision-stage"));
  await screen.until(() => expect(screen.q("decision-action-panel") !== undefined).toBe(false));
};

const confirm = async (screen: Screen) => {
  await screen.click(screen.q("decision-confirm-batch"));
  await screen.until(() => expect(screen.all("decision-batch-result")).toHaveLength(2));
};

describe("confirming decision cards in the week (PBI-16)", () => {
  it("requires an explicit choice before staging", async () => {
    const screen = await openWeek();
    await review(screen, TITLE[0]);
    expect(screen.input("decision-choice").value).toBe("");
    await screen.click(screen.q("decision-stage"));
    expect(screen.q("decision-choice")?.getAttribute("aria-invalid")).toBe("true");

    await choose(screen.q("decision-choice"), "option_2");
    await screen.click(screen.q("decision-stage"));
    await screen.until(() => expect(screen.q("decision-action-panel") !== undefined).toBe(false));
    expect(await saved(screen, TITLE[0])).not.toHaveProperty("choice");
  });

  it("stages both cards without writes and confirms their choices together", async () => {
    const screen = await openWeek();
    await stage(screen, TITLE[0], "option_2", "Bis Montag warten.");
    await stage(screen, TITLE[1], CHOICE);
    expect(await saved(screen, TITLE[0])).not.toHaveProperty("choice");
    expect(await saved(screen, TITLE[1])).not.toHaveProperty("choice");

    await confirm(screen);
    expect(screen.all("decision-batch-result").map((row) => row.textContent)).toEqual([
      expect.stringContaining(TITLE[0]),
      expect.stringContaining(TITLE[1]),
    ]);
    const confirmed = await saved(screen, TITLE[0]);
    expect(confirmed).toMatchObject({
      status: "decided",
      choice: "option_2",
      note: "Bis Montag warten.",
      community_id: AW,
      matter_ids: [matterId(1)],
    });
    expect(confirmed?.["decided_at"]).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(await saved(screen, TITLE[1])).toMatchObject({ status: "decided", choice: CHOICE });

    await review(screen, TITLE[0]);
    expect(screen.q("decision-choice")).toBeUndefined();
    expect(screen.q("decision-reopen")).toBeDefined();
  });

  it("keeps a deferred matter open and reachable with its default next-week date", async () => {
    const screen = await openWeek();
    await review(screen, TITLE[1]);
    expect(screen.input("decision-review-date").value).toBe("2026-12-03");
    await screen.type("decision-review-date", "2026-11-25");
    await screen.click(screen.q("decision-defer"));
    expect(screen.q("decision-review-date")?.getAttribute("aria-invalid")).toBe("true");
    expect(await saved(screen, TITLE[1])).not.toHaveProperty("review_on");

    await screen.type("decision-review-date", "2026-12-03");
    await screen.click(screen.q("decision-defer"));
    await screen.until(() => expect(screen.q("decision-action-panel") !== undefined).toBe(false));
    expect(await saved(screen, TITLE[1])).toMatchObject({
      status: "deferred",
      review_on: "2026-12-03",
    });
    const matter = (await savedRows(screen)).find(
      (record) => record.frontmatter?.["id"] === matterId(2),
    );
    expect(matter?.frontmatter?.["status"]).toBe("open");
    await screen.until(() => expect(screen.text("decision-history")).toContain(TITLE[1]));
    await screen.until(() =>
      expect(document.activeElement?.getAttribute("aria-label")).toContain(TITLE[1]),
    );
    await review(screen, TITLE[1]);
    expect(screen.q("decision-choice")).toBeUndefined();
    expect(screen.q("decision-reopen")).toBeUndefined();
  });

  it("makes a due deferred card selectable again", async () => {
    const screen = await openWeek({ status: "deferred", review_on: "2026-11-26" });
    await review(screen, TITLE[1]);
    expect(screen.input("decision-choice").value).toBe("");
    expect(screen.q("decision-stage")).toBeDefined();
  });

  it("keeps a reopened choice reachable when its matter moves into a full week's backlog", async () => {
    const screen = await openWeek(
      { status: "decided", choice: "option_2", decided_at: "2026-11-24T10:00:00.000Z" },
      true,
    );
    await review(screen, TITLE[1]);
    await screen.click(screen.q("decision-reopen"));
    await screen.until(() => expect(screen.q("decision-action-panel") !== undefined).toBe(false));
    expect(await saved(screen, TITLE[1])).toMatchObject({ status: "open", choice: "option_2" });
    await review(screen, TITLE[1]);
    expect(screen.input("decision-choice").value).toBe("");
    expect((screen.q("decision-card-option_2_label") as HTMLTextAreaElement).readOnly).toBe(true);
    expect((screen.q("decision-card-option_1_label") as HTMLTextAreaElement).readOnly).toBe(false);
    await screen.click(screen.button("Abbrechen"));
    await screen.until(() => expect(screen.text("decision-history")).toContain(TITLE[1]));
  });

  it("preserves the unstaged choice and context note when a draft edit is saved", async () => {
    const screen = await openWeek();
    await review(screen, TITLE[0]);
    await choose(screen.q("decision-choice"), CHOICE);
    await screen.type("decision-context-note", "Erst die Unterlagen anfordern.");
    await screen.type("decision-card-context", "Die Unterlagen liegen noch nicht vor.");
    expect(screen.q("decision-stage")?.getAttribute("aria-disabled")).toBe("true");
    await screen.click(screen.q("decision-card-save"));

    await screen.until(() =>
      expect(screen.q("decision-stage")?.getAttribute("aria-disabled")).toBeNull(),
    );
    expect(screen.input("decision-choice").value).toBe(CHOICE);
    expect(screen.input("decision-context-note").value).toBe("Erst die Unterlagen anfordern.");
    expect(await saved(screen, TITLE[0])).toMatchObject({
      context: "Die Unterlagen liegen noch nicht vor.",
    });
    expect(await saved(screen, TITLE[0])).not.toHaveProperty("choice");
    await screen.click(screen.button("Abbrechen"));
    await screen.until(() => expect(screen.q("discard-dialog")).toBeDefined());
    await screen.click(screen.button("Weiter bearbeiten"));
    expect(screen.input("decision-context-note").value).toBe("Erst die Unterlagen anfordern.");
  });

  it("reports a stale card separately while confirming the other staged card", async () => {
    const screen = await openWeek();
    await stage(screen, TITLE[0], CHOICE);
    await stage(screen, TITLE[1], CHOICE);
    screen.notes.seed(path(TITLE[0]), {
      ...card(1, TITLE[0]),
      option_1_consequences: "Die Auskunft entfällt.",
    });
    await confirm(screen);
    expect(screen.all("decision-batch-result").map((row) => row.dataset["outcome"])).toEqual([
      "failed",
      "confirmed",
    ]);
    expect(await saved(screen, TITLE[0])).not.toHaveProperty("choice");
    expect(await saved(screen, TITLE[1])).toMatchObject({ status: "decided", choice: CHOICE });
  });
});
