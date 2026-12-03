import { afterEach, describe, expect, it } from "vitest";
import { NoteStore } from "../../../../src/application/notes";
import { openRoute } from "../../../support/communities/screen";
import {
  AW,
  MANAGER,
  contactId,
  contactNote,
  matterId,
  matterNote,
  todoNote,
} from "../../../support/matters/fixture";
import { TG, choose, closeAll, vault } from "../../../support/matters/screen";
import { preloadSurface } from "../../../support/preload";

// Load the real Week components before timing the two-card interaction on a cold test worker.
await preloadSurface({ name: "week" });

afterEach(closeAll);

const CHOSEN = "Angebot einholen";
const CHOSEN_DETAIL = "Bitte sendet das Angebot.";
const RECOMMENDED = "Termin klären";
const REC_DRAFT = "Bitte nennt einen Termin.";
const INTERNAL_NOTE = "Interne Kontextnotiz";
const OUTGOING_DRAFT = "Bitte sendet das Angebot bis Montag.";
const TITLES = ["Dach prüfen", "Licht reparieren"] as const;

const decisionId = (n: number) => `decision-card-00000000-0000-4000-8000-00000000000${n}`;
const FIRST_CONFIRMATION = {
  decision_card_id: decisionId(1),
  decision_confirmed_at: "2026-11-24T10:00:00.000Z",
  decision_choice: "option_2",
  decision_revision: 0,
};
const plan = (n: number, title: string, choice: "option_1" | "option_2") => ({
  schema: "weg-manager.decision-card/v1",
  id: decisionId(n),
  title,
  community_id: AW,
  matter_ids: [matterId(n)],
  option_1_label: RECOMMENDED,
  option_1_consequences: "Der Termin ist bekannt.",
  option_2_label: CHOSEN,
  option_2_detail: CHOSEN_DETAIL,
  option_2_consequences: "Die Kosten werden vergleichbar.",
  recommendation: "option_1",
  draft: REC_DRAFT,
  note: INTERNAL_NOTE,
  choice,
  decided_at: FIRST_CONFIRMATION.decision_confirmed_at,
  status: "decided",
});

const openWeek = async (scenario?: "duplicate" | "prepared") => {
  const screen = await openRoute({ name: "week" }, "week-screen", {
    seed: (notes) => {
      vault(
        ["Dach.md", matterNote(1, { outcome: TITLES[0] })],
        ["Licht.md", matterNote(2, { outcome: TITLES[1] })],
      )(notes);
      notes.seed(
        "WEG Manager/Kontakte/Andere Verwaltung.md",
        contactNote(202, TG, {
          name: "Andere Verwaltung",
          roles: [`${TG}:manager`],
        }),
      );
      notes.seed(
        "WEG Manager/Kontakte/Privater Kontakt.md",
        contactNote(203, AW, { name: "Privater Kontakt", roles: [`${AW}:owner`], private: false }),
      );
      notes.seed("WEG Manager/Entscheidungskarten/Dach.md", plan(1, TITLES[0], "option_2"));
      notes.seed("WEG Manager/Entscheidungskarten/Licht.md", plan(2, TITLES[1], "option_1"));
      if (scenario !== undefined) {
        const title = scenario === "duplicate" ? "Entscheidungsbezogen" : CHOSEN;
        notes.seed(
          "WEG Manager/To-dos/Folge.md",
          todoNote(50, title, { ...FIRST_CONFIRMATION, matter_id: matterId(1) }),
        );
      }
      if (scenario === "duplicate") {
        notes.seed("WEG Manager/Entscheidungskarten/Kopie.md", plan(1, "Kopie", "option_2"));
        notes.seed("WEG Manager/To-dos/Manuell.md", todoNote(51, "Manueller Schritt"));
      }
      if (scenario === "prepared") {
        notes.seed(
          "WEG Manager/Nachrichtenentwürfe/Angebot.md",
          {
            ...FIRST_CONFIRMATION,
            schema: "weg-manager.message-draft/v1",
            id: "message-draft-00000000-0000-4000-8000-000000000001",
            title: CHOSEN,
            community_id: AW,
            matter_ids: [matterId(1)],
            recipient_ids: [MANAGER],
          },
          OUTGOING_DRAFT,
        );
      }
    },
    today: "2026-11-26",
  });
  await screen.until(() => expect(screen.text("decision-history")).toContain(TITLES[0]));
  return screen;
};

type Screen = Awaited<ReturnType<typeof openWeek>>;

const review = async (screen: Screen, title: string) => {
  await screen.click(
    screen
      .all("decision-review")
      .find((button) => button.getAttribute("aria-label")?.includes(title)),
  );
  await screen.until(() => expect(screen.q("decision-action-panel")).toBeDefined());
};

const preview = async (screen: Screen, title: string) => {
  await review(screen, title);
  await screen.click(screen.q("decision-follow-up"));
  await screen.until(() => expect(screen.q("decision-follow-up-form")).toBeDefined());
};

const stage = async (screen: Screen) => {
  await screen.click(screen.q("decision-follow-up-stage"));
  await screen.until(() => expect(screen.q("decision-follow-up-form") !== undefined).toBe(false));
};

const prepare = async (screen: Screen, count: number) => {
  await screen.click(screen.q("decision-follow-up-prepare"));
  await screen.until(() => expect(screen.all("decision-follow-up-result")).toHaveLength(count));
};

const outputs = (screen: Screen) =>
  screen.runtime
    .runPromise(NoteStore.use((store) => store.list))
    .then((notes) =>
      notes.filter((entry) => entry.frontmatter?.["decision_card_id"] !== undefined),
    );

describe("preparing follow-up work in the week (PBI-17)", () => {
  it("previews the confirmed choice and requires an eligible recipient for its message", async () => {
    const screen = await openWeek();
    await preview(screen, TITLES[0]);
    expect(screen.text("decision-follow-up-todo")).toContain(CHOSEN);
    expect(screen.text("decision-follow-up-internal")).toContain(INTERNAL_NOTE);
    expect(screen.q("decision-follow-up-message-body")).toBeUndefined();
    expect(await outputs(screen)).toHaveLength(0);

    await screen.click(screen.q("decision-follow-up-message"));
    expect(screen.input("decision-follow-up-message-body").value).toBe(CHOSEN_DETAIL);
    const recipients = screen.q("decision-follow-up-recipient") as HTMLSelectElement;
    expect([...recipients.options].map((option) => option.value)).toContain(MANAGER);
    expect([...recipients.options].map((option) => option.value)).not.toContain(contactId(202));
    expect([...recipients.options].map((option) => option.value)).not.toContain(contactId(203));
    await screen.click(screen.q("decision-follow-up-stage"));
    expect(recipients.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(recipients);
    await choose(recipients, MANAGER);
    await stage(screen);
    expect(await outputs(screen)).toHaveLength(0);
  });

  it("queues two confirmed choices and writes a message only for the opt-in recipient", async () => {
    const screen = await openWeek();
    await preview(screen, TITLES[0]);
    await screen.click(screen.q("decision-follow-up-message"));
    await choose(screen.q("decision-follow-up-recipient"), MANAGER);
    await screen.type("decision-follow-up-message-body", OUTGOING_DRAFT);
    await stage(screen);

    await preview(screen, TITLES[1]);
    await screen.click(screen.q("decision-follow-up-message"));
    expect(screen.input("decision-follow-up-message-body").value).toBe(REC_DRAFT);
    await screen.click(screen.q("decision-follow-up-message"));
    await stage(screen);
    expect(await outputs(screen)).toHaveLength(0);

    await prepare(screen, 2);
    const notes = await outputs(screen);
    expect(notes).toHaveLength(3);
    const todos = notes.filter((entry) => entry.frontmatter?.["schema"] === "weg-manager.todo/v1");
    expect(todos).toHaveLength(2);
    const message = notes.find(
      (entry) => entry.frontmatter?.["schema"] === "weg-manager.message-draft/v1",
    );
    expect(message?.frontmatter).toMatchObject({
      decision_card_id: decisionId(1),
      recipient_ids: [MANAGER],
    });
    expect(message && screen.notes.body(message.path)?.trim()).toBe(OUTGOING_DRAFT);
    expect(
      screen
        .all("decision-follow-up-result")
        .every((row) => row.querySelector("[data-testid=open-note]") !== null),
    ).toBe(true);
  });

  it("reuses existing notes and locks a generated to-do's association in its editor", async () => {
    const screen = await openWeek("prepared");
    await preview(screen, TITLES[0]);
    await screen.click(screen.q("decision-follow-up-message"));
    await choose(screen.q("decision-follow-up-recipient"), MANAGER);
    await screen.type("decision-follow-up-message-body", "Anderer Text");
    await stage(screen);
    await prepare(screen, 1);
    const notes = await outputs(screen);
    expect(notes).toHaveLength(2);
    const message = notes.find(
      (entry) => entry.frontmatter["schema"] === "weg-manager.message-draft/v1",
    );
    expect(message && screen.notes.body(message.path)?.trim()).toBe(OUTGOING_DRAFT);

    await screen.click(screen.button("Vorgänge"));
    await screen.until(() => expect(screen.q("segment-todos")).toBeDefined());
    await screen.click(screen.q("segment-todos"));
    await screen.until(() => expect(screen.all("todo-edit")).toHaveLength(1));
    const generated = screen.all("todo").find((row) => row.textContent.includes(CHOSEN));
    await screen.click(
      generated?.querySelector<HTMLElement>("[data-testid=todo-edit]") ?? undefined,
    );
    await screen.until(() => expect(screen.q("todo-form")).toBeDefined());
    expect((screen.q("todo-community_id") as HTMLSelectElement).disabled).toBe(true);
    expect((screen.q("todo-matter_id") as HTMLSelectElement).disabled).toBe(true);
  });

  it("shows existing follow-up as needing review after reopening, then superseded after withdrawal", async () => {
    const screen = await openWeek();
    await preview(screen, TITLES[0]);
    await stage(screen);
    await prepare(screen, 1);
    await review(screen, TITLES[0]);
    await screen.until(() =>
      expect(screen.text("decision-follow-up-existing")).toContain("Aktuell"),
    );

    await screen.click(screen.q("decision-reopen"));
    await screen.until(() => expect(screen.q("decision-action-panel") !== undefined).toBe(false));
    await review(screen, TITLES[0]);
    await screen.until(() =>
      expect(screen.text("decision-follow-up-existing")).toContain("Erneut prüfen"),
    );
    await screen.click(screen.q("decision-withdraw"));
    await screen.click(screen.q("decision-withdraw-confirm"));
    await screen.until(() => expect(screen.q("decision-action-panel") !== undefined).toBe(false));

    await review(screen, TITLES[0]);
    await screen.until(() =>
      expect(screen.text("decision-follow-up-existing")).toContain("Überholt"),
    );
    expect(screen.q("decision-follow-up")).toBeUndefined();
    expect(await outputs(screen)).toHaveLength(1);
    await screen.click(screen.button("Abbrechen"));
    await screen.click(screen.button("Vorgänge"));
    await screen.until(() => expect(screen.q("segment-todos")).toBeDefined());
    await screen.click(screen.q("segment-todos"));
    await screen.until(() => expect(screen.q("todos-follow-up-history")).toBeDefined());
    expect(screen.text("todos-follow-up-history")).toContain("Überholt");
    expect(screen.text("todos-follow-up-history")).toContain(TITLES[0]);
    expect(screen.q("todo-done")).toBeUndefined();
  });

  it("keeps follow-up from an ambiguous decision out of active coverage and work", async () => {
    const screen = await openWeek("duplicate");
    await screen.until(() => expect(screen.text("week-todo")).toContain("Manueller Schritt"));
    expect(screen.all("week-todo").map((row) => row.textContent)).not.toContain(
      "Entscheidungsbezogen",
    );
    await screen.click(screen.button("Vorgänge"));
    await screen.until(() => expect(screen.q("segment-todos")).toBeDefined());
    await screen.click(screen.q("segment-todos"));
    await screen.until(() =>
      expect(screen.text("todos-follow-up-history")).toContain("Erneut prüfen"),
    );
    expect(
      screen.q("todos-follow-up-history")?.querySelector("[data-testid=todo-done]"),
    ).toBeNull();
    expect(screen.all("todo-done")).toHaveLength(1);
  });
});
