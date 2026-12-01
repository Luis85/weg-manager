import { afterEach, describe, expect, it } from "vitest";
import { strToU8 } from "fflate";
import { closeAll, openSettings } from "../../../support/communities/screen";

afterEach(closeAll);

describe("workspace backup settings", () => {
  it("previews the local scope and waits for an explicit save", async () => {
    const screen = await openSettings("backup");
    screen.files.seed("WEG Manager/Gemeinschaften/A.md", strToU8("Raw test note\n"));
    await screen.click(screen.q("workspace-backup-preview"));
    await screen.until(() =>
      expect(screen.text("workspace-backup-selection")).toContain("1 Datei"),
    );
    expect(screen.files.paths()).toEqual(["WEG Manager/Gemeinschaften/A.md"]);
    await screen.click(screen.q("workspace-backup-save"));
    await screen.until(() =>
      expect(screen.text("workspace-backup-saved")).toContain("WEG Manager/Sicherungen/"),
    );
    expect(screen.files.paths().filter((path) => path.endsWith(".zip"))).toHaveLength(1);
  });

  it("shows missing references and names the incomplete save separately", async () => {
    const screen = await openSettings("backup", {
      seed: (notes) =>
        notes.seed("WEG Manager/Quellen/A.md", {
          schema: "weg-manager.source/v1",
          files: ["[[Fehlt.pdf]]"],
        }),
    });
    screen.files.seed(
      "WEG Manager/Quellen/A.md",
      strToU8("---\nschema: weg-manager.source/v1\nfiles: ['[[Fehlt.pdf]]']\n---\nRaw test note\n"),
    );
    await screen.click(screen.q("workspace-backup-preview"));
    await screen.until(() =>
      expect(screen.text("workspace-backup-missing")).toContain("Fehlt.pdf"),
    );
    expect(screen.text("workspace-backup-save")).toBe(
      "Sicherung ohne fehlende Originale speichern",
    );
  });
});
