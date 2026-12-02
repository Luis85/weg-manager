import { Result } from "effect";
import { afterEach, describe, expect, it } from "vitest";
import { NoteStore } from "../../../../src/application/notes";
import { openRoute } from "../../../support/communities/screen";
import { AW, matterId, matterNote } from "../../../support/matters/fixture";
import { TG, choose, closeAll, vault } from "../../../support/matters/screen";

const LIGHT = "WEG Manager/Entscheidungskarten/Beleuchtung.md";
const decision = (number: number, title: string, communityId = AW) => ({
  schema: "weg-manager.decision-card/v1",
  id: `decision-card-00000000-0000-4000-8000-00000000000${String(number)}`,
  community_id: communityId,
  matter_ids: [matterId(number)],
  title,
  status: "open",
  context: "Die Beleuchtung ist zu schwach.",
  option_1_label: "Lampe tauschen",
  option_1_consequences: "Schnellere Umsetzung",
  resolution_draft: "Die Beleuchtung soll besser werden.",
});

afterEach(closeAll);

const openAgenda = async () => {
  const screen = await openRoute({ name: "agenda" }, "agenda-screen", {
    today: "2026-12-02",
    seed: (notes) => {
      vault(
        ["Beleuchtung.md", matterNote(1)],
        ["Garage.md", matterNote(2, { community_id: TG })],
      )(notes);
      notes.seed(LIGHT, decision(1, "Beleuchtung klären"));
      notes.seed("WEG Manager/Entscheidungskarten/Garage.md", decision(2, "Garage klären", TG));
    },
  });
  await choose(screen.q("agenda-community"), AW);
  await screen.until(() => expect(screen.all("agenda-card")).toHaveLength(1));
  return screen;
};

type Screen = Awaited<ReturnType<typeof openAgenda>>;
const showPreview = async (screen: Screen) => {
  await screen.click(screen.q("agenda-card"));
  await screen.click(screen.q("agenda-preview-action"));
  await screen.until(() => expect(screen.q("agenda-preview")).toBeDefined());
};

describe("internal assembly agenda (PBI-35)", () => {
  it("requires card selection, resets the ordered preview when changing scope and saves on demand", async () => {
    const screen = await openAgenda();
    expect(screen.input("agenda-card").checked).toBe(false);
    await screen.click(screen.q("agenda-preview-action"));
    await screen.until(() =>
      expect(screen.text("agenda-selection-error")).toContain("Wähle mindestens eine"),
    );
    expect(document.activeElement).toBe(screen.q("agenda-selection-error"));
    expect(screen.q("agenda-save")).toBeUndefined();
    await showPreview(screen);
    expect(screen.text("agenda-preview")).toContain("Beleuchtung klären");
    expect(screen.files.paths()).toEqual([]);

    await choose(screen.q("agenda-community"), TG);
    await screen.until(() =>
      expect(screen.q("agenda-card")?.closest("label")?.textContent).toContain("Garage klären"),
    );
    expect(screen.q("agenda-preview")).toBeUndefined();
    expect(screen.input("agenda-card").checked).toBe(false);
    await showPreview(screen);
    const shown = screen.q("agenda-preview")?.textContent;
    expect(shown).toContain("Garage klären");
    expect(shown).not.toContain("Beleuchtung klären");
    await screen.click(screen.q("agenda-save"));
    await screen.until(() => expect(screen.text("agenda-saved")).toContain("Berichte/"));
    const [path] = screen.files.paths();
    if (path === undefined) throw new Error("Missing assembly draft file");
    expect(new TextDecoder().decode(screen.files.bytes(path))).toBe(shown);
    expect(screen.clipboard.writes()).toEqual([]);
  });

  it("takes a stale preview out of the save flow and allows a fresh review", async () => {
    const screen = await openAgenda();
    await showPreview(screen);
    await screen.runtime.runPromise(
      NoteStore.use((store) =>
        store.update(LIGHT, () =>
          Result.succeed({ set: { resolution_draft: "Aktueller Wortlaut" } }),
        ),
      ),
    );
    await screen.click(screen.q("agenda-save"));
    await screen.until(() => expect(screen.q("agenda-reload")).toBeDefined());
    expect(screen.q("agenda-save")).toBeUndefined();
    expect(screen.text("agenda-error")).toContain("Grundlage hat sich geändert");
    expect(document.activeElement).toBe(screen.q("agenda-error"));
    expect(screen.files.paths()).toEqual([]);
    await screen.click(screen.q("agenda-reload"));
    await screen.until(() => expect(screen.q("agenda-card")).toBeDefined());
    await showPreview(screen);
    expect(screen.text("agenda-preview")).toContain("Aktueller Wortlaut");
  });
});
