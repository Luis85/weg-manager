import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { browser, expect } from "@wdio/globals";
import { strToU8, zipSync } from "fflate";
import { describe, it } from "mocha";
import { openSection } from "../communities";
import { ROOT, installConsoleSpy, openView, pluginProblems } from "../support";
import { de } from "../texts";

const NOTE = "WEG Manager/Quellen/Import.md";
const ORIGINAL = "Externe Belege/Original.bin";
const MISSING = "Fehlt.pdf";
const MARKDOWN = strToU8(
  [
    "\uFEFF---",
    "schema: weg-manager.source/v1",
    "id: source-00000000-0000-4000-8000-000000000001",
    `files: ["[[${ORIGINAL}]]", "[[${MISSING}]]"]`,
    "---",
    `[[${ORIGINAL}]]`,
    "",
  ].join("\r\n"),
);
const BINARY = Uint8Array.of(0, 3, 255);

const restoreControl = (key: string) =>
  browser.$(ROOT).$(`[data-testid="workspace-restore-${key}"]`);

const backup = () => {
  const markdownEntry = "files/00000001.md";
  const originalEntry = "files/00000002.bin";
  const file = (path: string, entry: string, bytes: Uint8Array) => ({
    path,
    entry,
    size: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  });
  return zipSync(
    {
      "backup-manifest.json": strToU8(
        JSON.stringify({
          schema: "weg-manager.backup/v1",
          root_folder: "WEG Manager",
          created_on: "2026-12-01",
          files: [file(NOTE, markdownEntry, MARKDOWN), file(ORIGINAL, originalEntry, BINARY)],
          missing_references: [{ from: NOTE, target: MISSING }],
        }),
      ),
      [markdownEntry]: MARKDOWN,
      [originalEntry]: BINARY,
    },
    { level: 0 },
  );
};

const readVaultBytes = (path: string) =>
  browser.executeObsidian(async ({ app }, filename) => {
    const file = app.vault.getFileByPath(filename);
    return file === null ? null : [...new Uint8Array(await app.vault.readBinary(file))];
  }, path);

const removeFixtureNotes = () =>
  browser.executeObsidian(
    async ({ app }, paths) => {
      for (const path of paths) {
        const file = app.vault.getFileByPath(path);
        if (file !== null) await app.vault.delete(file);
      }
    },
    ["Willkommen.md", "Notizen/Heizung.md", "Notizen/Dachrinne.md"],
  );

describe("workspace restore", function () {
  it("protects an occupied vault and restores exact notes, originals and references after confirmation", async function () {
    const folder = mkdtempSync(join(tmpdir(), "weg-restore-"));
    const archive = join(folder, "workspace.zip");
    try {
      writeFileSync(archive, backup());
      await installConsoleSpy();
      await openView();
      await browser.$(ROOT).$("[data-testid=settings-sections]").waitForDisplayed();
      await openSection(de.notes.backup.title);
      const input = restoreControl("file");
      await input.waitForDisplayed();
      await input.setValue(archive);
      const preview = restoreControl("preview");
      await expect(preview).not.toHaveAttribute("aria-disabled", "true");
      await preview.click();
      await expect(browser.$(ROOT).$("[role=alert]")).toHaveText(
        expect.stringContaining(de.notes.errors.workspaceRestore.detail.destination),
      );
      await expect(restoreControl("apply")).not.toExist();
      expect(await readVaultBytes(NOTE)).toBeNull();
      expect(await readVaultBytes("Willkommen.md")).not.toBeNull();

      await removeFixtureNotes();
      await preview.click();
      await expect(restoreControl("missing")).toHaveText(expect.stringContaining(MISSING));
      expect(await readVaultBytes(NOTE)).toBeNull();
      expect(await readVaultBytes(ORIGINAL)).toBeNull();
      const apply = restoreControl("apply");
      await expect(apply).toHaveAttribute("aria-disabled", "true");
      await restoreControl("confirm").click();
      await expect(apply).not.toHaveAttribute("aria-disabled", "true");
      await apply.click();
      await restoreControl("done").waitForDisplayed();
      expect(await readVaultBytes(NOTE)).toEqual([...MARKDOWN]);
      expect(await readVaultBytes(ORIGINAL)).toEqual([...BINARY]);
      await browser.waitUntil(() =>
        browser.executeObsidian(
          ({ app }, [note, original]) => {
            const file = app.vault.getFileByPath(note);
            return (
              file !== null &&
              app.metadataCache.getFileCache(file)?.frontmatter?.["schema"] ===
                "weg-manager.source/v1" &&
              app.metadataCache.getFirstLinkpathDest(original, note)?.path === original
            );
          },
          [NOTE, ORIGINAL] as const,
        ),
      );
      expect(await pluginProblems()).toEqual([]);
    } finally {
      rmSync(archive, { force: true });
      rmdirSync(folder);
    }
  });
});
