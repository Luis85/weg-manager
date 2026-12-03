import { browser, expect } from "@wdio/globals";
import { existsSync, mkdtempSync, readFileSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "mocha";
import { community, fileText, writeNote } from "../communities";
import { MANAGER, matterFixtureNote, writeCommunityAndManager } from "../matters";
import { ROOT, installConsoleSpy, openFrameScreen, openView, pluginProblems } from "../support";
import { de } from "../texts";

const AW = community(1, { short_code: "AW" });
const MATTER_ID = "matter-00000000-0000-4000-8000-000000000001";
const SUBJECT = "Anlage prüfen";
const SOURCES = "WEG Manager/Quellen";
const NOTE = SOURCES + "/" + SUBJECT + ".md";
const COPY = SOURCES + "/AW/2026-11-20 Mail " + SUBJECT + ".pdf";

const seedMatter = async () => {
  await writeCommunityAndManager(AW);
  await writeNote(
    "WEG Manager/Vorgänge/Anlage abgelegt.md",
    matterFixtureNote("matter", {
      id: MATTER_ID,
      number: 5,
      community_id: AW.id,
      kind: "manager_promise",
      topic: "Anlage",
      outcome: "Anlage abgelegt",
      responsible_id: MANAGER,
      status: "open",
      source: "Mail",
      next_step: "Anlage prüfen",
    }),
  );
};

const sourcePaths = () =>
  browser.executeObsidian(
    ({ app }, prefix) =>
      app.vault
        .getFiles()
        .map(({ path }) => path)
        .filter((path) => path.startsWith(prefix))
        .toSorted(),
    SOURCES + "/",
  );

describe("resuming a submitted source capture (PBI-31)", function () {
  it("reopens the stored source and moves only the remaining unchanged original", async function () {
    const folder = mkdtempSync(join(tmpdir(), "weg-capture-"));
    const path = join(folder, "Beleg.pdf");
    const reviewed = Buffer.from([1, 2, 255]);
    const replacement = Buffer.from([7, 8, 9]);
    try {
      writeFileSync(path, reviewed);
      await seedMatter();
      await installConsoleSpy();
      await openView();
      await openFrameScreen(de.matters.route, "matters-screen");
      const control = (key: string) => browser.$(ROOT).$("[data-testid=" + key + "]");
      const history = control("matter-history-toggle");
      await history.click();
      await control("source-add").click();
      await control("source-subject").setValue(SUBJECT);
      await control("source-received_on").setValue("2026-11-20");
      await control("source-origin").setValue("Nachricht zum Testvorgang");
      await control("source-text").setValue("Die ausgewählte Datei bleibt erhalten.");
      await control("source-files").setValue(path);
      await expect(control("source-targets")).toHaveText(expect.stringContaining(COPY));
      const move = control("source-move");
      await move.waitForEnabled();
      await move.click();
      writeFileSync(path, replacement);
      await control("source-save").click();
      await expect(control("source-capture-remaining")).toHaveText(
        expect.stringContaining("Beleg.pdf"),
      );
      expect(readFileSync(path)).toEqual(replacement);
      const note = (await fileText(NOTE)) ?? "";
      expect(note).toContain("[[" + COPY + "]]");
      expect(note.trimEnd().endsWith("Die ausgewählte Datei bleibt erhalten.")).toBe(true);
      expect(await sourcePaths()).toEqual([COPY, NOTE]);

      const resume = control("source-capture-resume");
      await expect(resume).not.toHaveAttribute("aria-disabled", "true");
      await history.scrollIntoView({ block: "center" });
      await history.waitForStable();
      await history.click();
      await expect(history).toHaveAttribute("aria-expanded", "false");
      await expect(control("source-capture-recovery")).not.toExist();
      await history.click();
      await expect(control("source-capture-remaining")).toBeDisplayed();
      writeFileSync(path, reviewed);
      await expect(resume).not.toHaveAttribute("aria-disabled", "true");
      await resume.click();
      await expect(control("source-capture-recovery")).not.toExist();
      expect(existsSync(path)).toBe(false);
      expect(await sourcePaths()).toEqual([COPY, NOTE]);
      expect(await fileText(NOTE)).toBe(note);
      expect(await pluginProblems()).toEqual([]);
    } finally {
      rmSync(path, { force: true });
      rmdirSync(folder);
    }
  });
});
