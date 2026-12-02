import { afterEach, describe, expect, it } from "vitest";
import {
  classifySourceContent,
  confirmSourceClassification,
  readSourceClassification,
  sourceList,
} from "../../../../src/application/matters";
import { openRoute } from "../../../support/communities/screen";
import { AW, matterId, matterNote } from "../../../support/matters/fixture";
import { TG, choose, closeAll, vault } from "../../../support/matters/screen";

const sourceId = (id: number) => `source-00000000-0000-4000-8000-00000000000${id}`;
const sourcePath = (id: number) => `WEG Manager/Quellen/Sachstand ${id}.md`;
const history = (id: number, date: string) =>
  `- ${date} Interner Verlauf [kind:: reply] [actor:: board] [source_id:: ${sourceId(id)}] [recorded:: 2026-12-01] [id:: 0011223${id}]`;

afterEach(closeAll);

const openQuarterly = async () => {
  const screen = await openRoute({ name: "outbox" }, "outbox-screen", {
    today: "2026-12-01",
    seed: (notes) => {
      vault([
        "Hof.md",
        matterNote(1),
        `## Verlauf\n\n${history(1, "2026-10-12")}\n${history(2, "2026-09-10")}\n`,
      ])(notes);
      notes.seed(sourcePath(1), source(1), "Die Begehung hat stattgefunden.");
      notes.seed(sourcePath(2), source(2), "Für den Hof liegt ein Angebot vor.");
    },
  });
  expect(screen.q("quarterly-open")).toBeDefined();
  const { runtime } = screen;
  const { records } = await runtime.runPromise(sourceList);
  await Promise.all(
    records.map(async (row) => {
      const { text } = await runtime.runPromise(readSourceClassification(row));
      await runtime.runPromise(
        classifySourceContent(row, text, { classification: "information", reason: "" }),
      );
      const { text: classified } = await runtime.runPromise(readSourceClassification(row));
      await runtime.runPromise(confirmSourceClassification(row, classified));
    }),
  );
  await screen.click(screen.q("quarterly-open"));
  await screen.until(() => expect(screen.q("quarterly-community")).toBeDefined());
  return screen;
};

const source = (id: number) => ({
  schema: "weg-manager.source/v1",
  id: sourceId(id),
  subject: "Sachstand",
  kind: "mail",
  origin: "Mail",
  community_id: AW,
  matter_ids: [matterId(1)],
});

type Screen = Awaited<ReturnType<typeof openQuarterly>>;
const fact = (screen: Screen, date: string) =>
  screen
    .all("quarterly-fact")
    .find((choice) => choice.closest("label")?.textContent.includes(date));
const showPreview = async (screen: Screen) => {
  await screen.click(screen.q("quarterly-preview-action"));
  await screen.until(() => expect(screen.q("quarterly-preview")).toBeDefined());
};

describe("community quarterly report (PBI-34)", () => {
  it("saves the exact combined preview only after separately reviewing both current editions", async () => {
    const screen = await openQuarterly();
    await choose(screen.q("quarterly-community"), AW);
    await screen.until(() => expect(screen.all("quarterly-fact")).toHaveLength(2));
    expect(screen.input("quarterly-year").value).toBe("2026");
    expect(screen.input("quarterly-quarter").value).toBe("4");
    expect(fact(screen, "2026-09-10")?.closest("label")?.textContent).toContain("Übertrag");
    expect(
      screen.all("quarterly-fact").every((choice) => !(choice as HTMLInputElement).checked),
    ).toBe(true);
    await screen.click(screen.q("quarterly-preview-action"));
    expect(screen.q("quarterly-selection-error")).toBe(document.activeElement);

    await screen.click(fact(screen, "2026-10-12"));
    await screen.type("quarterly-german", "Unser Quartalsüberblick.");
    await screen.type("quarterly-english", "Our quarterly summary.");
    await showPreview(screen);
    expect(screen.q("quarterly-preview")?.textContent).toContain("Die Begehung hat stattgefunden.");
    expect(screen.q("quarterly-preview")?.textContent).not.toContain(
      "Für den Hof liegt ein Angebot vor.",
    );
    await screen.click(screen.q("quarterly-review-german"));
    await screen.click(screen.q("quarterly-save"));
    expect(screen.files.paths()).toEqual([]);
    await screen.click(screen.q("quarterly-review-english"));
    await screen.type("quarterly-english", "Our updated quarterly summary.");
    expect(screen.q("quarterly-preview")).toBeUndefined();

    await screen.click(fact(screen, "2026-09-10"));
    await showPreview(screen);
    expect(screen.input("quarterly-review-german").checked).toBe(false);
    expect(screen.input("quarterly-review-english").checked).toBe(false);
    const shown = screen.q("quarterly-preview")?.textContent;
    expect(shown).toContain("Unser Quartalsüberblick.");
    expect(shown).toContain("Our updated quarterly summary.");
    expect(shown).toContain("Für den Hof liegt ein Angebot vor.");
    expect(shown).toContain("Übertrag");

    await screen.click(screen.q("quarterly-review-german"));
    await screen.click(screen.q("quarterly-review-english"));
    await screen.click(screen.q("quarterly-save"));
    await screen.until(() => expect(screen.q("quarterly-saved")).toBeDefined());
    expect(screen.files.paths()).toHaveLength(1);
    const [path = ""] = screen.files.paths();
    expect(path).toMatch(/^WEG Manager\/Berichte\/.+\.md$/);
    expect(new TextDecoder().decode(screen.files.bytes(path))).toBe(shown);
  });

  it("clears the selection and reviewed preview when changing community", async () => {
    const screen = await openQuarterly();
    await choose(screen.q("quarterly-community"), AW);
    await screen.until(() => expect(fact(screen, "2026-10-12")).toBeDefined());
    await screen.click(fact(screen, "2026-10-12"));
    await screen.type("quarterly-german", "Sachstand für Ahornweg.");
    await screen.type("quarterly-english", "Status for Ahornweg.");
    await showPreview(screen);
    await screen.click(screen.q("quarterly-review-german"));

    await choose(screen.q("quarterly-community"), TG);
    await screen.until(() => expect(screen.q("quarterly-empty")).toBeDefined());
    expect(screen.q("quarterly-preview")).toBeUndefined();
    expect(screen.all("quarterly-fact")).toHaveLength(0);
    await choose(screen.q("quarterly-community"), AW);
    await screen.until(() => expect(fact(screen, "2026-10-12")).toBeDefined());
    expect((fact(screen, "2026-10-12") as HTMLInputElement).checked).toBe(false);
    expect(screen.input("quarterly-german").value).toBe("");
    expect(screen.input("quarterly-english").value).toBe("");
  });

  it("withdraws a reviewed preview if the factual source changes before saving", async () => {
    const screen = await openQuarterly();
    await choose(screen.q("quarterly-community"), AW);
    await screen.until(() => expect(fact(screen, "2026-10-12")).toBeDefined());
    await screen.click(fact(screen, "2026-10-12"));
    await screen.type("quarterly-german", "Sachstand für Ahornweg.");
    await screen.type("quarterly-english", "Status for Ahornweg.");
    await showPreview(screen);
    await screen.click(screen.q("quarterly-review-german"));
    await screen.click(screen.q("quarterly-review-english"));

    screen.notes.seed(sourcePath(1), source(1), "Die Begehung wurde abgesagt.");
    await screen.click(screen.q("quarterly-save"));
    await screen.until(() => expect(screen.q("quarterly-reload")).toBeDefined());
    expect(screen.q("quarterly-preview")).toBeUndefined();
    expect(screen.files.paths()).toEqual([]);
    await screen.click(screen.q("quarterly-reload"));
    await screen.until(() => expect(screen.all("quarterly-fact")).toHaveLength(1));
    expect(fact(screen, "2026-10-12")).toBeUndefined();
    expect(fact(screen, "2026-09-10")).toBeDefined();
    expect(screen.input("quarterly-german").value).toBe("Sachstand für Ahornweg.");
  });
});
