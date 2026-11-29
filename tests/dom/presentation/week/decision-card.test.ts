import { afterEach, describe, expect, it } from "vitest";
import { NoteStore } from "../../../../src/application/notes";
import { openRoute, type Memory } from "../../../support/communities/screen";
import { AW, matterId, matterNote } from "../../../support/matters/fixture";
import { choose, closeAll, vault } from "../../../support/matters/screen";

afterEach(closeAll);

const SOURCE = "source-00000000-0000-4000-8000-000000000070";
const UNCHECKED = "source-00000000-0000-4000-8000-000000000071";
const MISSING = "source-00000000-0000-4000-8000-000000000072";
const SECOND_MATTER_SOURCE = "source-00000000-0000-4000-8000-000000000074";

const source = (id: string, subject: string, matterIds: readonly string[]) => ({
  schema: "weg-manager.source/v1",
  id,
  subject,
  kind: "document",
  community_id: AW,
  matter_ids: matterIds,
  origin: "Ablage",
});

const openWeek = async (extra?: (notes: Memory) => void) => {
  const screen = await openRoute({ name: "week" }, "week-screen", {
    seed: (notes) => {
      vault(
        ["R.md", matterNote(5, { outcome: "Lampe ersetzen", due_on: "2026-12-10" })],
        ["U.md", matterNote(6, { outcome: "Tür reparieren", due_on: "2026-11-27" })],
      )(notes);
      notes.seed("WEG Manager/Quellen/Angebot.md", source(SOURCE, "Angebot", [matterId(5)]));
      notes.seed(
        "WEG Manager/Quellen/Auftrag.md",
        source(SECOND_MATTER_SOURCE, "Auftrag", [matterId(6)]),
      );
      notes.seed("WEG Manager/Quellen/Eingang.md", source(UNCHECKED, "Eingang", []));
      extra?.(notes);
    },
    today: "2026-11-26",
  });
  await screen.until(() => expect(screen.all("decision-review")).toHaveLength(2));
  return screen;
};

type Screen = Awaited<ReturnType<typeof openWeek>>;

const cards = (screen: Screen) =>
  screen.runtime
    .runPromise(NoteStore.use((store) => store.list))
    .then((notes) =>
      notes.filter((note) => note.frontmatter?.["schema"] === "weg-manager.decision-card/v1"),
    );

const openCard = async (screen: Screen, index = 0) => {
  const trigger = screen.all("decision-review")[index];
  await screen.click(trigger);
  await screen.until(() => expect(screen.q("decision-card-form")).toBeDefined());
  return trigger;
};

const checkSource = (screen: Screen, field: string, id: string) =>
  screen.q(`decision-card-${field}`)?.querySelector(`input[value="${id}"]`);

describe("checking a decision card from the week (PBI-15)", () => {
  it("opens each candidate separately, fills context and the editable draft, and returns focus", async () => {
    const screen = await openWeek();
    const trigger = await openCard(screen, 1);
    expect(screen.input("decision-card-title").value).toContain("Tür reparieren");
    expect(screen.input("decision-card-context").value).toContain("Tür reparieren");
    expect(screen.input("decision-card-draft").value).toBe("Nachfragen.");
    expect(screen.text("decision-card-options-incomplete")).toContain("ausgearbeitete Option");
    expect(document.activeElement).toBe(screen.q("decision-card-title"));
    expect(await cards(screen)).toHaveLength(0);

    await screen.click(screen.button("Abbrechen"));
    await screen.until(() => expect(screen.q("decision-card-form")).toBeUndefined());
    await screen.until(() => expect(document.activeElement).toBe(trigger));
  });

  it("saves one true option with independent evidence and reopens the same record", async () => {
    const screen = await openWeek();
    await openCard(screen);
    expect(screen.text("decision-card-context_source_ids")).toContain("Keine Quelle");
    expect(checkSource(screen, "context_source_ids", UNCHECKED)).toBeNull();
    expect(screen.text("decision-card-unchecked")).toContain("ungeprüft");
    await screen.click(checkSource(screen, "context_source_ids", SOURCE) ?? undefined);
    expect(
      (checkSource(screen, "recommendation_source_ids", SOURCE) as HTMLInputElement).checked,
    ).toBe(false);

    await screen.type("decision-card-option_1_label", "Angebot prüfen");
    await screen.click(screen.q("decision-card-save"));
    await screen.until(() => expect(screen.q("form-summary")).toBeDefined());
    expect(document.activeElement).toBe(screen.q("decision-card-option_1_consequences"));
    expect(await cards(screen)).toHaveLength(0);

    await screen.type("decision-card-option_1_consequences", "Kosten und Termin werden geklärt.");
    expect(screen.q("decision-card-options-incomplete")).toBeUndefined();
    await choose(screen.q("decision-card-recommendation"), "option_1");
    await screen.type("decision-card-draft", "Angebot bitte anhand der Kosten prüfen.");
    await screen.type("decision-card-uncertainty", "Termin offen.");
    await screen.type("decision-card-resolution_draft", "Das Angebot wird angenommen.");
    await choose(screen.q("decision-card-resolution_source_id"), SOURCE);
    await screen.click(screen.q("decision-card-save"));
    await screen.until(() => expect(screen.q("decision-card-form")).toBeUndefined());
    const [saved] = await cards(screen);
    expect(saved?.frontmatter).toMatchObject({
      matter_ids: [matterId(5)],
      option_1_label: "Angebot prüfen",
      recommendation: "option_1",
      context_source_ids: [SOURCE],
      uncertainty: "Termin offen.",
      draft: "Angebot bitte anhand der Kosten prüfen.",
      resolution_draft: "Das Angebot wird angenommen.",
      resolution_source_id: SOURCE,
    });
    expect(saved?.frontmatter).not.toHaveProperty("recommendation_source_ids");
    expect(saved?.frontmatter).not.toHaveProperty("option_2_label");

    await openCard(screen);
    expect(screen.input("decision-card-option_1_label").value).toBe("Angebot prüfen");
    expect(screen.input("decision-card-uncertainty").value).toBe("Termin offen.");
    expect(screen.input("decision-card-resolution_source_id").value).toBe(SOURCE);
    await screen.type("decision-card-draft", "Kosten erfragen.");
    await screen.click(screen.q("decision-card-save"));
    await screen.until(() => expect(screen.q("decision-card-form")).toBeUndefined());
    const updated = await cards(screen);
    expect(updated).toHaveLength(1);
    expect(updated[0]?.frontmatter).toMatchObject({
      id: saved?.frontmatter?.["id"],
      draft: "Kosten erfragen.",
    });
  });

  it("shows a selected source that disappeared and allows keeping it through other edits", async () => {
    const screen = await openWeek((notes) => {
      notes.seed("WEG Manager/Entscheidungskarten/Lampe.md", {
        schema: "weg-manager.decision-card/v1",
        id: "decision-card-00000000-0000-4000-8000-000000000073",
        title: "Beleuchtung",
        context: "Ergebnis",
        community_id: AW,
        matter_ids: [matterId(5), matterId(6)],
        context_source_ids: [MISSING, SECOND_MATTER_SOURCE],
        status: "open",
      });
    });
    await openCard(screen);
    expect(screen.text("decision-card-context_source_ids")).toContain("Quelle fehlt");
    expect(screen.text("decision-card-context_source_ids")).toContain("Auftrag");
    expect((checkSource(screen, "context_source_ids", MISSING) as HTMLInputElement).checked).toBe(
      true,
    );
    await screen.type("decision-card-draft", "Angebot abwarten.");
    await screen.click(screen.q("decision-card-save"));
    await screen.until(() => expect(screen.q("decision-card-form")).toBeUndefined());
    expect((await cards(screen))[0]?.frontmatter).toMatchObject({
      context_source_ids: [MISSING, SECOND_MATTER_SOURCE],
      draft: "Angebot abwarten.",
    });
  });
});
