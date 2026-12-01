import { browser, expect } from "@wdio/globals";
import { unzipSync } from "fflate";
import { describe, it } from "mocha";
import { originalClassificationHistory } from "../../support/matters/classification";
import { community, filesIn, fileText, writeNote } from "../communities";
import { MANAGER, matterFixtureNote, writeCommunityAndManager } from "../matters";
import { ROOT, installConsoleSpy, openFrameScreen, openView, pluginProblems } from "../support";
import { de } from "../texts";

const AW = community(1, { name: "Ahornweg", short_code: "AW" });
const MATTER = "matter-00000000-0000-4000-8000-000000000001";
const FILE = "WEG Manager/Quellen/Geprüfter Beleg.png";
const OMITTED = "WEG Manager/Quellen/Nicht gewählt.png";
const FOLDER = "WEG Manager/Ausgabestände";
const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

const prepareVault = async () => {
  await writeCommunityAndManager(AW);
  await writeNote(
    "WEG Manager/Vorgänge/Dach prüfen.md",
    matterFixtureNote("matter", {
      id: MATTER,
      community_id: AW.id,
      number: 1,
      kind: "manager_promise",
      topic: "Dach",
      outcome: "Dach prüfen",
      status: "open",
      source: "Beleg",
      responsible_id: MANAGER,
      next_step: "Termin erfragen",
    }),
  );
  const source = {
    id: "source-00000000-0000-4000-8000-000000000001",
    community_id: AW.id,
    matter_ids: [MATTER],
    subject: "Beleg",
    kind: "document",
    origin: "Ablage",
    files: [`[[${FILE}]]`, `[[${OMITTED}]]`],
  };
  const bytes = Buffer.from(PNG, "base64");
  await writeNote(
    "WEG Manager/Quellen/Beleg.md",
    matterFixtureNote("source", {
      ...source,
      classification_history: [
        ...originalClassificationHistory(source, FILE, bytes),
        ...originalClassificationHistory(source, OMITTED, bytes),
      ],
    }),
  );
  await browser.executeObsidian(
    async ({ app }, paths, contents) => {
      const data = Uint8Array.from(atob(contents), (character) => character.charCodeAt(0));
      for (const path of paths) await app.vault.createBinary(path, data.buffer);
    },
    [FILE, OMITTED],
    PNG,
  );
};

const control = (id: string) => browser.$(ROOT).$(`[data-testid="output-${id}"]`);

const expectHandoffPackage = async (body: string) => {
  const action = control("package-save");
  await action.waitForDisplayed();
  await action.click();
  const path = control("package-path");
  await path.waitForDisplayed();
  const output = await path.getText();
  expect(output).toMatch(/^WEG Manager\/Ausgabepakete\/.+\.zip$/);
  const bytes = await browser.executeObsidian(
    async ({ app }, archive) =>
      Array.from(new Uint8Array(await app.vault.adapter.readBinary(archive))),
    output,
  );
  const files = unzipSync(Uint8Array.from(bytes));
  expect(Object.keys(files)).toHaveLength(3);
  const text = new TextDecoder().decode(files["Sachstand.md"]);
  const index = new TextDecoder().decode(files["Anlagen.md"]);
  expect(text).toBe(body);
  expect(index).toContain("Anlagen/001-Geprufter-Beleg.png");
  expect(index).not.toContain("Nicht-gewahlt");
  const original = Object.keys(files).find((file) => file.startsWith("Anlagen/"));
  if (original === undefined) throw new Error("Missing selected original in the ZIP.");
  expect(files[original]).toEqual(Uint8Array.from(Buffer.from(PNG, "base64")));
};

const clipboardProbe = () =>
  browser.executeObsidian(() => {
    const target = window as Window & { outputCopies?: string[] };
    target.outputCopies = [];
    Object.defineProperty(navigator.clipboard, "writeText", {
      configurable: true,
      value: (text: string) => {
        target.outputCopies?.push(text);
        return Promise.resolve();
      },
    });
  });

describe("checking a recipient-specific output (PBI-28)", function () {
  it("opens from a matter and saves and copies only the reviewed text and chosen attachment", async function () {
    await installConsoleSpy();
    await clipboardProbe();
    await prepareVault();
    await openView();
    await openFrameScreen(de.matters.route, "matters-screen");
    const root = browser.$(ROOT);
    await root.$("[data-testid=matter-history-toggle]").click();
    await root.$("[data-testid=matter-output-open]").click();
    await control("screen").waitForDisplayed();
    await control("recipient").selectByAttribute("value", `manager:${MANAGER}`);
    const sectionChoices = () => root.$$('[data-testid="output-section-choice"]');
    await browser.waitUntil(async () => (await sectionChoices()).length > 0);
    const [section] = await sectionChoices();
    if (section === undefined) throw new Error("Missing output section choice.");
    await section.click();
    const attachment = root.$(`[data-testid="output-attachment-choice"][value="${FILE}"]`);
    await attachment.waitForDisplayed();
    await attachment.click();
    await control("render-preview").click();
    await control("preview-body").waitForDisplayed();
    const body = await browser.execute(
      () => document.querySelector('[data-testid="output-preview-body"]')?.textContent ?? "",
    );
    expect(body).toContain("Verwaltung");
    expect(body).toContain("Ahornweg");
    await expect(control("preview-attachments")).toHaveText(
      expect.stringContaining("Geprüfter Beleg.png"),
    );
    await expect(control("preview-attachments")).not.toHaveText(
      expect.stringContaining("Nicht gewählt"),
    );
    expect(await filesIn(FOLDER)).toEqual([]);
    await control("confirm").click();
    await control("save").click();
    await control("copy").waitForDisplayed();
    await control("copy").click();
    const copies = () =>
      browser.executeObsidian(
        () => (window as Window & { outputCopies?: string[] }).outputCopies ?? [],
      );
    await browser.waitUntil(async () => (await copies()).length === 1);
    expect(await copies()).toEqual([body]);
    const [path] = await filesIn(FOLDER);
    if (path === undefined) throw new Error("Missing confirmed output note.");
    const stored = (await fileText(path)) ?? "";
    expect(stored).toContain("schema: weg-manager.output/v1");
    expect(stored).toContain(FILE);
    expect(stored).not.toContain(OMITTED);
    expect(stored.slice(stored.indexOf("\n---\n") + 5)).toBe(body);
    await expectHandoffPackage(body);
    expect(await pluginProblems()).toEqual([]);
  });
});
