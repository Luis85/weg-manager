import { createHash } from "node:crypto";
import { strToU8, zipSync } from "fflate";
import { afterEach, describe, expect, it } from "vitest";
import { de } from "../../../../src/application/messages";
import { closeAll, openSettings, settle } from "../../../support/communities/screen";

const ROOT = "WEG Manager";
const NOTE = `${ROOT}/Quellen/A.md`;
const ORIGINAL = "Originale/Angebot.pdf";
const NOTE_BYTES = strToU8(
  "---\nschema: weg-manager.source/v1\nfiles: ['[[Fehlt.pdf]]']\n---\nQuelle\n",
);
const ORIGINAL_BYTES = new Uint8Array([0, 27, 128, 255]);

afterEach(closeAll);

const fixture = (createdOn = "2026-12-01") => {
  const entries = [
    { path: NOTE, entry: "files/00000001.md", bytes: NOTE_BYTES },
    { path: ORIGINAL, entry: "files/00000002.bin", bytes: ORIGINAL_BYTES },
  ];
  return zipSync(
    {
      "backup-manifest.json": strToU8(
        JSON.stringify({
          schema: "weg-manager.backup/v1",
          root_folder: ROOT,
          created_on: createdOn,
          files: entries.map(({ path, entry, bytes }) => ({
            path,
            entry,
            size: bytes.length,
            sha256: createHash("sha256").update(bytes).digest("hex"),
          })),
          missing_references: [{ from: NOTE, target: "Fehlt.pdf" }],
        }),
      ),
      ...Object.fromEntries(entries.map(({ entry, bytes }) => [entry, bytes])),
    },
    { level: 0 },
  );
};

type Screen = Awaited<ReturnType<typeof openSettings>>;

const pick = (screen: Screen, file: File) => {
  const input = screen.input("workspace-restore-file");
  expect(input.type).toBe("file");
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  input.dispatchEvent(new Event("change"));
};

const archive = (createdOn?: string) =>
  new File([fixture(createdOn)], "Sicherung.zip", { type: "application/zip" });

const inspect = async (screen: Screen) => {
  await screen.click(screen.q("workspace-restore-preview"));
  await screen.until(() => expect(screen.q("workspace-restore-selection")).toBeDefined());
};

describe("workspace restore settings (PBI-30)", () => {
  it("reviews the archive and restores only after confirming the dates, target and recorded gaps", async () => {
    const screen = await openSettings("backup");
    expect(screen.q("workspace-restore-confirm")).toBeUndefined();
    pick(screen, archive());
    await settle();
    await inspect(screen);
    expect(screen.text("workspace-restore-selection")).toContain("2026-12-01");
    expect(screen.text("workspace-restore-selection")).toContain(ROOT);
    expect(screen.text("workspace-restore-selection")).toContain("2");
    expect(screen.text("workspace-restore-missing")).toContain("Fehlt.pdf");
    expect(screen.files.paths()).toEqual([]);
    await screen.click(screen.q("workspace-restore-apply"));
    expect(screen.files.paths()).toEqual([]);

    await screen.click(screen.q("workspace-restore-confirm"));
    await screen.click(screen.q("workspace-restore-apply"));
    await screen.until(() => expect(screen.q("workspace-restore-done")).toBeDefined());
    expect(screen.files.bytes(NOTE)).toEqual(NOTE_BYTES);
    expect(screen.files.bytes(ORIGINAL)).toEqual(ORIGINAL_BYTES);
  });

  it("preserves identical files while offering the remaining files for an interrupted restore", async () => {
    const screen = await openSettings("backup", { language: "en" });
    screen.files.seed(NOTE, NOTE_BYTES);
    pick(screen, archive());
    await settle();
    await inspect(screen);
    expect(screen.text("workspace-restore-selection")).toContain("Already present");
    expect(screen.text("workspace-restore-present")).toBe("1");
    expect(screen.files.paths()).toEqual([NOTE]);
    await screen.click(screen.q("workspace-restore-confirm"));
    await screen.click(screen.q("workspace-restore-apply"));
    await screen.until(() => expect(screen.q("workspace-restore-done")).toBeDefined());
    expect(screen.files.bytes(NOTE)).toEqual(NOTE_BYTES);
    expect(screen.files.bytes(ORIGINAL)).toEqual(ORIGINAL_BYTES);
  });

  it("clears confirmation on a new selection and does not display a discarded file read", async () => {
    const screen = await openSettings("backup");
    pick(screen, archive());
    await settle();
    await inspect(screen);
    await screen.click(screen.q("workspace-restore-confirm"));
    const older = archive();
    let finishRead: ((bytes: ArrayBuffer) => void) | undefined;
    const pending = new Promise<ArrayBuffer>((resolve) => {
      finishRead = resolve;
    });
    Object.defineProperty(older, "arrayBuffer", { value: () => pending });
    pick(screen, older);
    await settle();
    expect(screen.q("workspace-restore-confirm")).toBeUndefined();
    await screen.click(screen.q("workspace-restore-preview"));
    pick(screen, archive("2026-12-02"));
    await settle();
    await inspect(screen);
    finishRead?.(fixture().slice().buffer);
    await settle();
    expect(screen.input("workspace-restore-confirm").checked).toBe(false);
    expect(screen.text("workspace-restore-selection")).toContain("2026-12-02");
    expect(screen.files.paths()).toEqual([]);
  });

  it("reports an unreadable local file and lets the user inspect a replacement", async () => {
    const screen = await openSettings("backup");
    const unreadable = archive();
    Object.defineProperty(unreadable, "arrayBuffer", {
      value: () => Promise.reject(new Error("File read failed")),
    });
    pick(screen, unreadable);
    await settle();
    await screen.click(screen.q("workspace-restore-preview"));
    await screen.until(() =>
      expect(screen.root.querySelector("[role=alert]")?.textContent).toContain(
        de.notes.errors.workspaceRestore.detail.archive,
      ),
    );
    expect(screen.q("workspace-restore-apply")).toBeUndefined();
    expect(screen.files.paths()).toEqual([]);

    pick(screen, archive());
    await settle();
    await inspect(screen);
    expect(screen.root.querySelector("[role=alert]")).toBeNull();
  });

  it("rejects a file beyond the classic ZIP limit before reading its bytes", async () => {
    const screen = await openSettings("backup");
    const oversized = archive();
    let reads = 0;
    Object.defineProperties(oversized, {
      size: { value: 0xffffffff },
      arrayBuffer: {
        value: async () => {
          reads += 1;
          return new ArrayBuffer(0);
        },
      },
    });
    pick(screen, oversized);
    await settle();
    await screen.click(screen.q("workspace-restore-preview"));
    await screen.until(() =>
      expect(screen.root.querySelector("[role=alert]")?.textContent).toContain(
        de.notes.errors.workspaceRestore.detail.archive,
      ),
    );
    expect(reads).toBe(0);
  });
});
