import { browser, expect } from "@wdio/globals";
import { strFromU8, strToU8, unzipSync } from "fflate";
import { describe, it } from "mocha";
import { openSection, writeNotes } from "../communities";
import { ROOT, installConsoleSpy, openView, pluginProblems } from "../support";
import { de } from "../texts";

const BROKEN = "WEG Manager/Quellen/Kaputt.md";
const SOURCE = "Verschoben/Quelle.md";
const ZIP = "WEG Manager/Sicherungen/";
const notes = [
  [BROKEN, "\uFEFF---\r\nunknown: [\r\n---\r\nEigener Inhalt\r\n"],
  [SOURCE, "---\nschema: weg-manager.source/v1\nfiles: ['[[Fehlt.pdf]]']\n---\nQuelle\n"],
  ["Privat/Ohne Bezug.md", "Nicht im Arbeitsbereich\n"],
] as const;

const backupControl = (key: string) => browser.$(ROOT).$(`[data-testid="workspace-backup-${key}"]`);

const createdBackup = () =>
  browser.executeObsidian(async ({ app }, prefix) => {
    const file = app.vault
      .getFiles()
      .find(({ path }) => path.startsWith(prefix) && path.endsWith(".zip"));
    if (file === undefined) throw new Error("Missing test backup");
    return [...new Uint8Array(await app.vault.readBinary(file))];
  }, ZIP);

describe("workspace backup", function () {
  it("writes a readable ZIP with unchanged bytes and recorded gaps after explicit confirmation", async function () {
    await installConsoleSpy();
    await writeNotes(notes);
    await openView();
    await browser.$(ROOT).$("[data-testid=settings-sections]").waitForDisplayed();
    await openSection(de.notes.backup.title);
    const preview = backupControl("preview");
    await preview.waitForDisplayed();
    await preview.click();
    await expect(backupControl("missing")).toHaveText(expect.stringContaining("Fehlt.pdf"));
    const save = backupControl("save");
    await save.waitForDisplayed();
    await save.click();
    await expect(backupControl("saved")).toHaveText(expect.stringContaining(ZIP));

    const archive = unzipSync(Uint8Array.from(await createdBackup()));
    const manifest = archive["backup-manifest.json"];
    if (manifest === undefined) throw new Error("Missing test manifest");
    const decoded = JSON.parse(strFromU8(manifest)) as {
      files: { path: string; entry: string }[];
      missing_references: { from: string; target: string }[];
    };
    expect(decoded.missing_references).toEqual([{ from: SOURCE, target: "Fehlt.pdf" }]);
    expect(decoded.files.map(({ path }) => path)).not.toContain("Privat/Ohne Bezug.md");
    const entry = decoded.files.find(({ path }) => path === BROKEN)?.entry;
    expect(archive[entry ?? "missing"]).toEqual(strToU8(notes[0][1]));
    expect(await pluginProblems()).toEqual([]);
  });
});
