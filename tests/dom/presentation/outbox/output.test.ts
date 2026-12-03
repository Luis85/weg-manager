import { afterEach, describe, expect, it } from "vitest";
import {
  classifySourceContent,
  confirmSourceClassification,
  readSourceClassification,
  sourceList,
  type Source,
} from "../../../../src/application/matters";
import { NoteStore } from "../../../../src/application/notes";
import { openRoute } from "../../../support/communities/screen";
import { AW, MANAGER, contactNote, matterId, matterNote } from "../../../support/matters/fixture";
import { TG, choose, closeAll, vault } from "../../../support/matters/screen";
import { preloadSurface } from "../../../support/preload";

const ROOT = "WEG Manager/Quellen";
const FIRST = `${ROOT}/Dach.pdf`;
const SECOND = `${ROOT}/Beilage.pdf`;
const ANCHOR = matterId(1);
const MANAGER_PATH = "WEG Manager/Kontakte/Verwaltung.md";
const OUTCOME = "Dach klären";

await preloadSurface({ name: "matters" }, { name: "output", matterId: ANCHOR });

afterEach(closeAll);

const openOutput = async () => {
  const screen = await openRoute({ name: "matters" }, "matters-screen", {
    today: "2026-12-01",
    seed: (notes) => {
      vault(
        ["Dach.md", matterNote(1, { outcome: OUTCOME, next_step: "Termin anfragen." })],
        ["Fassade.md", matterNote(2, { outcome: "Fassade klären" })],
        ["Garage.md", matterNote(3, { outcome: "Garage klären", community_id: TG })],
      )(notes);
      notes.seed(
        MANAGER_PATH,
        contactNote(201, AW, { name: "Verwaltung", roles: [`${AW}:manager`, `${AW}:deputy`] }),
      );
      notes.seed(
        `${ROOT}/Angebot.md`,
        {
          schema: "weg-manager.source/v1",
          id: "source-00000000-0000-4000-8000-000000000001",
          subject: "Angebot",
          kind: "document",
          community_id: AW,
          matter_ids: [ANCHOR],
          origin: "Ablage",
          files: [`[[${FIRST}]]`, `[[${SECOND}]]`],
        },
        "Ein Angebot liegt vor.\n\nInterne Kalkulation auslassen.\n",
      );
      notes.seed(
        "WEG Manager/Kontakte/Garagenverwaltung.md",
        contactNote(202, TG, { name: "Garagenverwaltung", roles: [`${TG}:manager`] }),
      );
    },
  });
  const history = () =>
    screen
      .all("matter")
      .find(
        (card) => card.querySelector("[data-testid=matter-name]")?.textContent?.trim() === OUTCOME,
      )
      ?.querySelector("[data-testid=matter-history-toggle]") ?? undefined;
  // Enter through the visible matter, after its indexed identity can be used by OutputScreen.
  await screen.until(() => expect(history()).toBeDefined());
  await screen.click(history());
  await screen.until(() => expect(screen.q("matter-output-open")).toBeDefined());
  await screen.click(screen.q("matter-output-open"));
  await screen.until(() => expect(screen.q("output-recipient")).toBeDefined());
  return screen;
};

type Screen = Awaited<ReturnType<typeof openOutput>>;

const reviewOriginal = async (runtime: Screen["runtime"], source: Source, path: string) => {
  const candidate = async () => {
    const read = await runtime.runPromise(readSourceClassification(source));
    const item = read.originals.find(
      ({ target }) => target.kind === "original" && target.path === path,
    );
    if (item === undefined) throw new Error("Missing original fixture");
    return item;
  };
  await runtime.runPromise(
    classifySourceContent(source, await candidate(), { classification: "information", reason: "" }),
  );
  await runtime.runPromise(confirmSourceClassification(source, await candidate()));
};

const prepareOriginals = async ({ runtime, files }: Screen) => {
  files.seed(FIRST);
  files.seed(SECOND);
  const [source] = (await runtime.runPromise(sourceList)).records;
  if (source === undefined) throw new Error("Missing source fixture");
  await reviewOriginal(runtime, source, FIRST);
  await reviewOriginal(runtime, source, SECOND);
};

const choice = (screen: Screen, group: string, value: string) =>
  screen
    .all(`output-${group}-choice`)
    .find((element) => (element as HTMLInputElement).value === value);

const chooseRecipient = async (screen: Screen, recipient: string) => {
  await screen.until(() => expect(screen.q("output-recipient")).toBeDefined());
  await choose(screen.q("output-recipient"), recipient);
  await screen.until(() => expect(screen.all("output-section-choice").length).toBeGreaterThan(0));
};

describe("recipient-specific reviewed output (PBI-28)", () => {
  it("saves and copies exactly the reviewed text and remembers only explicitly chosen attachments", async () => {
    const screen = await openOutput();
    await prepareOriginals(screen);
    await chooseRecipient(screen, `manager:${MANAGER}`);
    expect(choice(screen, "matter", matterId(3))).toBeUndefined();
    expect((choice(screen, "matter", ANCHOR) as HTMLInputElement).checked).toBe(true);
    expect(screen.q("output-recipient")?.textContent).not.toContain("Garagenverwaltung");
    expect(screen.q("output-recipient")?.textContent).toContain("Vertretung · Verwaltung");
    expect(
      screen.all("output-attachment-choice").map((row) => (row as HTMLInputElement).checked),
    ).toEqual([false, false]);

    await screen.click(screen.q("output-section-choice"));
    await screen.click(choice(screen, "attachment", FIRST));
    await screen.click(screen.q("output-render-preview"));
    await screen.until(() => expect(screen.q("output-preview")).toBeDefined());
    const shown = screen.q("output-preview-body")?.textContent;
    expect(shown).toContain("Ahornweg");
    expect(shown).toContain("Verwaltung");
    expect(screen.text("output-preview-attachments")).toContain("Dach.pdf");
    expect(screen.text("output-preview-attachments")).not.toContain("Beilage.pdf");

    await screen.click(screen.q("output-save"));
    expect(screen.q("output-saved")).toBeUndefined();
    await screen.click(screen.q("output-confirm"));
    await screen.click(screen.q("output-save"));
    await screen.until(() => expect(screen.q("output-saved")).toBeDefined());
    const note = (await screen.runtime.runPromise(NoteStore.use((store) => store.list))).find(
      ({ frontmatter }) => frontmatter?.["schema"] === "weg-manager.output/v1",
    );
    if (note?.frontmatter === undefined) throw new Error("Missing reviewed output note");
    expect(note.frontmatter).toMatchObject({ community_id: AW, attachment_paths: [FIRST] });
    expect(
      await screen.runtime.runPromise(NoteStore.use((store) => store.readBody(note.path))),
    ).toBe(shown);

    await screen.click(screen.q("output-copy"));
    await screen.until(() => expect(screen.clipboard.writes()).toEqual([shown]));
    expect(screen.q("open-note")).toBeDefined();

    expect(screen.q("output-package-path")).toBeUndefined();
    expect(screen.q("output-package-save")).toBeDefined();
    await screen.click(screen.q("output-package-save"));
    await screen.until(() =>
      expect(screen.text("output-package-path")).toMatch(/Ausgabepakete\/.+\.zip$/),
    );

    screen.files.seed(FIRST, Uint8Array.of(9));
    await screen.click(screen.q("output-package-save"));
    await screen.until(() =>
      expect(screen.text("output-package-error")).toContain(
        "Eine ausgewählte Anlage fehlt oder hat sich geändert",
      ),
    );
    expect(screen.q("output-package-path")).toBeUndefined();
    screen.files.seed(FIRST);

    screen.notes.seed(note.path, note.frontmatter, "Veränderte Fassung.");
    await screen.click(screen.q("output-copy"));
    await screen.until(() => expect(screen.q("output-reload")).toBeDefined());
    expect(screen.q("output-preview")).toBeUndefined();
    expect(screen.clipboard.writes()).toEqual([shown]);
    await screen.click(screen.q("output-reload"));
    await screen.until(() => expect(screen.all("output-section-choice").length).toBeGreaterThan(0));
    expect(
      screen.all("output-attachment-choice").every((row) => !(row as HTMLInputElement).checked),
    ).toBe(true);
  });

  it("packages a saved status from the same case after changing the editor selection", async () => {
    const screen = await openOutput();
    await chooseRecipient(screen, `deputy:${MANAGER}`);
    await screen.click(screen.q("output-section-choice"));
    await screen.click(screen.q("output-render-preview"));
    await screen.until(() => expect(screen.q("output-confirm")).toBeDefined());
    await screen.click(screen.q("output-confirm"));
    await screen.click(screen.q("output-save"));
    await screen.until(() => expect(screen.q("output-saved")).toBeDefined());

    await chooseRecipient(screen, "owners");
    expect(screen.q("output-preview")).toBeUndefined();
    expect(screen.q("output-saved-outputs")).toBeDefined();
    await screen.click(screen.q("output-saved-outputs"));
    await screen.until(() => expect(screen.q("output-package-saved-save")).toBeDefined());
    expect(screen.text("output-saved-output")).toContain("Interne Vertretung");
    expect(screen.text("output-saved-output")).toContain("Vertretung · Verwaltung");
    await screen.click(screen.q("output-package-saved-save"));
    await screen.until(() =>
      expect(screen.text("output-package-path")).toMatch(/Ausgabepakete\/.+\.zip$/),
    );
  });

  it("discards a checked preview when the recipient changes", async () => {
    const screen = await openOutput();
    await chooseRecipient(screen, "owners");
    await screen.click(screen.q("output-render-preview"));
    expect(screen.q("output-selection-error")).toBe(document.activeElement);
    await screen.click(screen.q("output-section-choice"));
    await screen.click(screen.q("output-render-preview"));
    await screen.until(() => expect(screen.q("output-confirm")).toBeDefined());
    await screen.click(screen.q("output-confirm"));
    expect(screen.input("output-confirm").checked).toBe(true);

    await chooseRecipient(screen, `manager:${MANAGER}`);
    expect(screen.q("output-preview")).toBeUndefined();
    expect(screen.q("output-copy")).toBeUndefined();
    expect(
      screen.all("output-section-choice").every((row) => !(row as HTMLInputElement).checked),
    ).toBe(true);
    await screen.click(screen.q("output-section-choice"));
    await screen.click(screen.q("output-render-preview"));
    await screen.until(() => expect(screen.input("output-confirm").checked).toBe(false));
  });

  it("reloads recipient choices after a previously displayed contact loses its roles", async () => {
    const screen = await openOutput();
    await screen.until(() => expect(screen.q("output-recipient")).toBeDefined());
    screen.notes.seed(
      MANAGER_PATH,
      contactNote(201, AW, { name: "Verwaltung", roles: [`${AW}:owner`] }),
    );
    await choose(screen.q("output-recipient"), `manager:${MANAGER}`);
    await screen.until(() => expect(screen.q("output-reload")).toBeDefined());
    await screen.click(screen.q("output-reload"));
    await screen.until(() =>
      expect(screen.q("output-recipient")?.textContent).not.toContain("Verwaltung"),
    );
    expect(screen.q("output-recipient")?.textContent).toContain("Eigentümerkreis");
  });
});
