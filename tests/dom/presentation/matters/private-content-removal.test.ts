import { afterEach, describe, expect, it } from "vitest";
import { AW, FOLDER, matterId, matterNote } from "../../../support/matters/fixture";
import { choose, closeAll, openMatters, vault } from "../../../support/matters/screen";

afterEach(closeAll);

const SOURCES = "WEG Manager/Quellen";
const SOURCE = `${SOURCES}/Angebot.md`;
const LINKED = `${SOURCES}/Zweiter Beleg.md`;
const ORIGINAL = `${SOURCES}/AW/Original.pdf`;
const MATTER = `${FOLDER}/A.md`;
const PRIVATE = "Privater Vermerk";
const SOURCE_TEXT = `Sachstand\r\n${PRIVATE} bleibt im Entwurf.`;
const HISTORY = [
  "## Verlauf",
  "",
  `- 2026-11-10 Termin – ${PRIVATE} [kind:: note] [actor:: board] [recorded:: 2026-11-10] [id:: aaaa0001]`,
  "- 2026-11-10 Stand geändert [kind:: status_change] [actor:: board] [status:: open] [recorded:: 2026-11-10] [id:: aaaa0002]",
  "",
].join("\n");

const sourceNote = (n: number, files: readonly string[]) => ({
  schema: "weg-manager.source/v1",
  id: `source-00000000-0000-4000-8000-00000000007${n}`,
  subject: `Beleg ${n}`,
  kind: "mail",
  community_id: AW,
  matter_ids: [matterId(5)],
  origin: "Manuelle Erfassung",
  files,
});

const setup = async (mode: "text" | "history" | "original") => {
  const screen = await openMatters((notes) => {
    vault(["A.md", matterNote(5, { outcome: "Lampe ersetzt" }), mode === "history" ? HISTORY : ""])(
      notes,
    );
    if (mode === "text") notes.seed(SOURCE, sourceNote(1, []), SOURCE_TEXT);
    if (mode === "original") {
      notes.seed(SOURCE, sourceNote(1, [`[[${ORIGINAL}]]`]), "Erster Beleg");
      notes.seed(LINKED, sourceNote(2, ["[[Original.pdf]]"]), "Zweiter Beleg");
    }
  });
  if (mode === "original") screen.files.seed(ORIGINAL, new Uint8Array([1, 2]));
  await screen.until(() => expect(screen.names()).toEqual(["Lampe ersetzt"]));
  await screen.click(screen.q("matter-history-toggle"));
  return screen;
};

type Screen = Awaited<ReturnType<typeof setup>>;

const open = async (screen: Screen, trigger: string) => {
  await screen.until(() => expect(screen.q(trigger)).toBeDefined());
  await screen.click(screen.q(trigger));
  await screen.until(() => expect(screen.q("retention-decision")).toBeDefined());
};

const markPrivateText = (screen: Screen) => {
  const text = screen.q("private-content-text");
  if (!(text instanceof HTMLTextAreaElement)) throw new Error("no selectable text preview");
  expect(text.readOnly).toBe(true);
  const start = text.value.indexOf(PRIVATE);
  expect(start).toBeGreaterThanOrEqual(0);
  text.setSelectionRange(start, start + PRIVATE.length);
  text.dispatchEvent(new Event("select"));
};

describe("controlled private content removal in Matters (PBI-27)", () => {
  it("requires a selected range and explicit confirmation before redacting source text", async () => {
    const screen = await setup("text");
    await open(screen, "source-text-retention-open");
    await choose(screen.q("retention-decision"), "remove");
    await choose(screen.q("retention-reason"), "unnecessary");
    await screen.click(screen.q("retention-save"));
    expect(screen.notes.body(SOURCE)).toBe(SOURCE_TEXT);

    markPrivateText(screen);
    await screen.until(() => expect(screen.text("retention-selection")).toBe(PRIVATE));
    await screen.click(screen.q("retention-save"));
    expect(screen.notes.body(SOURCE)).toBe(SOURCE_TEXT);
    await screen.click(screen.q("retention-confirmation"));
    await screen.click(screen.q("retention-save"));
    await screen.until(() => expect(screen.q("private-content-text")).toBeUndefined());
    await screen.until(() =>
      expect(screen.text("source-body")).toBe("Sachstand bleibt im Entwurf."),
    );
    expect(screen.notes.body(SOURCE)).toMatch(/Sachstand\r\n.* bleibt im Entwurf\./);
    expect(screen.notes.body(SOURCE)).not.toContain(PRIVATE);
    await screen.until(() => expect(screen.q("retention-saved")).toBeDefined());
  });

  it("records keeping a manual entry while leaving its contents intact", async () => {
    const screen = await setup("history");
    await open(screen, "history-text-retention-open");
    expect(screen.all("history-text-retention-open")).toHaveLength(1);
    markPrivateText(screen);
    await choose(screen.q("retention-decision"), "retain");
    await choose(screen.q("retention-reason"), "required");
    await screen.click(screen.q("retention-confirmation"));
    await screen.click(screen.q("retention-save"));
    await screen.until(() => expect(screen.q("retention-saved")).toBeDefined());
    expect(screen.notes.body(MATTER)).toBe(HISTORY);
    expect(screen.text("history-entry")).toContain(PRIVATE);
    await screen.until(() =>
      expect(screen.text("retention-audit")).toContain("Aufbewahrung erforderlich"),
    );
  });

  it("shows another source reference and the copy warning before removing a linked original", async () => {
    const screen = await setup("original");
    await open(screen, "source-original-retention-open");
    await screen.until(() => expect(screen.text("retention-references")).toContain(LINKED));
    expect(screen.text("retention-copy-warning")).toContain("Sicherungen");
    expect(screen.text("retention-trash-warning")).toContain("Papierkorb");
    expect(screen.files.paths()).toEqual([ORIGINAL]);
    await choose(screen.q("retention-decision"), "remove");
    await choose(screen.q("retention-reason"), "incorrect");
    await screen.click(screen.q("retention-confirmation"));
    await screen.click(screen.q("retention-save"));
    await screen.until(() => expect(screen.files.paths()).toEqual([]));
    await screen.until(() => expect(screen.q("source-file")).toBeUndefined());
    await screen.until(() => expect(screen.q("retention-removed-original")).toBeDefined());
    expect(screen.text("retention-removed-original")).not.toContain("Original.pdf");
  });

  it("blocks removing an original with a manual reference while allowing it to be kept", async () => {
    const screen = await setup("original");
    screen.files.seedReference(ORIGINAL, { notePath: "Manuelle Referenz.md" });
    await open(screen, "source-original-retention-open");
    expect(screen.text("retention-references")).toContain("Manuelle Referenz.md");
    expect(screen.q("retention-blocked")).toBeDefined();
    await choose(screen.q("retention-decision"), "remove");
    await choose(screen.q("retention-reason"), "unnecessary");
    await screen.click(screen.q("retention-confirmation"));
    expect(screen.q("retention-save")?.getAttribute("aria-disabled")).toBe("true");
    await screen.click(screen.q("retention-save"));
    expect(screen.files.paths()).toEqual([ORIGINAL]);

    await choose(screen.q("retention-decision"), "retain");
    await choose(screen.q("retention-reason"), "required");
    expect(screen.input("retention-confirmation").checked).toBe(false);
    await screen.click(screen.q("retention-confirmation"));
    await screen.click(screen.q("retention-save"));
    await screen.until(() => expect(screen.q("retention-saved")).toBeDefined());
    expect(screen.files.paths()).toEqual([ORIGINAL]);
  });
});
