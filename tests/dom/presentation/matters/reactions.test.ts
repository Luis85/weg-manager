import { afterEach, describe, expect, it } from "vitest";
import { NoteStore } from "../../../../src/application/notes";
import { AW, FOLDER, matterId, matterNote } from "../../../support/matters/fixture";
import { TG, choose, closeAll, openMatters, vault } from "../../../support/matters/screen";

afterEach(closeAll);

const PATH = `${FOLDER}/A.md`;
const LINKED = "source-00000000-0000-4000-8000-000000000001";
const OTHER = "source-00000000-0000-4000-8000-000000000002";
const UNRELATED = "source-00000000-0000-4000-8000-000000000003";
const LINKED_PATH = "WEG Manager/Quellen/Passend.md";
const SOURCE = {
  schema: "weg-manager.source/v1",
  subject: "Foto der gelieferten Teile",
  kind: "mail",
  origin: "Mail der Verwaltung",
  community_id: AW,
  matter_ids: [matterId(5)],
  id: LINKED,
};

const openHistory = async () => {
  const screen = await openMatters((notes) => {
    vault([
      "A.md",
      matterNote(5, {
        outcome: "Lampe ersetzt",
        due_on: "2026-11-30",
        due_kind: "promise",
        due_checked: "confirmed",
      }),
    ])(notes);
    notes.seed(LINKED_PATH, SOURCE, "Teile wurden geliefert.");
    notes.seed("WEG Manager/Quellen/Fremd.md", { ...SOURCE, id: OTHER, community_id: TG }, "");
    notes.seed(
      "WEG Manager/Quellen/Ohne Bezug.md",
      { ...SOURCE, id: UNRELATED, matter_ids: [] },
      "",
    );
  });
  await screen.until(() => expect(screen.names()).toEqual(["Lampe ersetzt"]));
  await screen.click(screen.q("matter-history-toggle"));
  await screen.click(screen.q("reaction-open"));
  return screen;
};

type Screen = Awaited<ReturnType<typeof openHistory>>;
const savedMatter = async (screen: Screen) =>
  (await screen.runtime.runPromise(NoteStore.use((store) => store.list))).find(
    (note) => note.path === PATH,
  )?.frontmatter;

describe("classifying an incoming reaction from the matter history", () => {
  it("records evidenced partial work and its remainder with the original matter state", async () => {
    const screen = await openHistory();
    await choose(screen.q("reaction-kind"), "partial");
    await screen.until(() =>
      expect(
        [...(screen.q("reaction-source") as HTMLSelectElement).options].map(({ value }) => value),
      ).toEqual(["", LINKED]),
    );
    await choose(screen.q("reaction-source"), LINKED);
    await screen.type("reaction-text", "Ersatzteile sind eingetroffen");
    await screen.type("reaction-remaining", "Montage steht aus");
    expect(screen.input("reaction-date").value).toBe("");
    await screen.until(() =>
      expect(screen.q("reaction-save")?.getAttribute("aria-disabled")).toBeNull(),
    );
    await screen.click(screen.q("reaction-save"));

    await screen.until(() =>
      expect(screen.text("history-entry")).toContain("Ersatzteile sind eingetroffen"),
    );
    expect(screen.text("reaction-history-remaining")).toContain("Montage steht aus");
    expect(screen.q("reaction-history-evidence")?.textContent).toContain(
      "Foto der gelieferten Teile",
    );
    await expect(savedMatter(screen)).resolves.toMatchObject({
      status: "open",
      due_on: "2026-11-30",
    });
  });

  it("requires explicit confirmation of fulfilment against the expected outcome", async () => {
    const screen = await openHistory();
    await choose(screen.q("reaction-kind"), "fulfilment");
    expect(screen.text("reaction-outcome")).toContain("Lampe ersetzt");
    await screen.type("reaction-text", "Funktionsprüfung erfolgreich");
    await screen.type("reaction-date", "2026-11-25");
    await screen.type("reaction-origin", "Sichtprüfung vor Ort");
    await screen.click(screen.q("reaction-save"));
    expect(screen.notes.body(PATH)).toBe("");
    expect((screen.q("reaction-confirm") as HTMLInputElement).checked).toBe(false);
    await screen.click(screen.q("reaction-confirm"));
    await screen.click(screen.q("reaction-save"));

    await screen.until(async () => {
      await expect(savedMatter(screen)).resolves.toMatchObject({
        status: "done",
        done_on: "2026-11-25",
      });
      expect(screen.text("history-entry")).toContain("Funktionsprüfung erfolgreich");
      expect(screen.q("reaction-open")).toBeUndefined();
    });
    expect(screen.text("reaction-history-outcome")).toContain("Lampe ersetzt");
  });

  it("refuses to accept a new date after the body of its selected source changes", async () => {
    const screen = await openHistory();
    await choose(screen.q("reaction-kind"), "new_date");
    await screen.type("reaction-text", "Angebotenen Termin geprüft");
    await screen.type("reaction-due", "2026-12-04");
    await screen.until(() =>
      expect((screen.q("reaction-source") as HTMLSelectElement).options).toHaveLength(2),
    );
    await choose(screen.q("reaction-source"), LINKED);
    await screen.until(() => expect(screen.input("reaction-confirm").disabled).toBe(false));
    await screen.click(screen.q("reaction-confirm"));
    screen.notes.seed(LINKED_PATH, SOURCE, "Der Termin wurde zurückgezogen.");
    await screen.click(screen.q("reaction-save"));
    await screen.until(() =>
      expect(screen.text("reaction-form")).toContain("Vorgang oder Quelle wurde geändert"),
    );
    expect(screen.notes.body(PATH)).toBe("");
    await expect(savedMatter(screen)).resolves.toHaveProperty("due_on", "2026-11-30");
  });
});
