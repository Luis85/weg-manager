import { Effect } from "effect";
import { afterEach, describe, expect, it } from "vitest";
import { startSourceCapture } from "../../../../src/application/matters";
import { de } from "../../../../src/application/messages";
import { LocalFileRemoveError, LocalFiles } from "../../../../src/application/notes";
import { AW, matterId, matterNote } from "../../../support/matters/fixture";
import { choose, closeAll, openMatters, vault } from "../../../support/matters/screen";
import type { Memory } from "../../../support/communities/screen";
import { preloadSurface } from "../../../support/preload";

await preloadSurface({ name: "matters" });

afterEach(closeAll);

const t = de.matters.sources;
const SOURCES = "WEG Manager/Quellen";

/** A source note of matter 5; `extra` overrides any key. */
const sourceNote = (extra: Record<string, unknown> = {}) => ({
  schema: "weg-manager.source/v1",
  id: "source-00000000-0000-4000-8000-000000000071",
  subject: "Angebot",
  kind: "mail",
  community_id: AW,
  matter_ids: [matterId(5)],
  received_on: "2026-11-20",
  origin: "Mail der Verwaltung",
  ...extra,
});

/** The matters screen with matter 5, its history open; `seed` adds notes. */
const withHistory = async (seed: (notes: Memory) => void = () => undefined) => {
  const screen = await openMatters((notes) => {
    vault(["A.md", matterNote(5, { outcome: "Lampe ersetzt" }), ""])(notes);
    seed(notes);
  });
  await screen.until(() => expect(screen.names()).toEqual(["Lampe ersetzt"]));
  await screen.click(screen.q("matter-history-toggle"));
  await screen.until(() => expect(screen.q("matter-sources")).toBeDefined());
  return screen;
};

/** Picks `files` in the file input, as the system dialog would. */
const selectFiles = (screen: Awaited<ReturnType<typeof withHistory>>, files: File[]) => {
  const input = screen.q("source-files") as HTMLInputElement;
  Object.defineProperty(input, "files", { value: files, configurable: true });
  input.dispatchEvent(new Event("change"));
};
const pickFiles = async (screen: Awaited<ReturnType<typeof withHistory>>, files: File[]) => {
  selectFiles(screen, files);
  await screen.until(() => expect(screen.q("source-mode")).toBeDefined());
};

const typeSourceText = (screen: Awaited<ReturnType<typeof withHistory>>, value: string) => {
  const field = screen.q("source-text")?.querySelector("textarea") ?? screen.q("source-text");
  if (!(field instanceof HTMLTextAreaElement)) throw new Error("Missing source text field.");
  field.value = value;
  field.dispatchEvent(new Event("input"));
};

const startForm = async (subject: string) => {
  const screen = await withHistory();
  await screen.click(screen.q("source-add"));
  await screen.type("source-subject", subject);
  await screen.type("source-origin", "Mail der Verwaltung");
  return screen;
};

const withPartialMove = async () => {
  const screen = await withHistory();
  const subject = "Originale der Mail";
  const first = { name: "beleg.pdf", bytes: new Uint8Array([1]), handle: "first" };
  const second = { name: "anlage.txt", bytes: new Uint8Array([2]), handle: "second" };
  const start = startSourceCapture(matterId(5), {
    input: {
      subject,
      kind: "mail",
      community_id: AW,
      matter_ids: [matterId(5)],
      received_on: "2026-11-26",
      origin: "Mail der Verwaltung",
      message_ref: "",
      link: "",
      files: [],
    },
    text: "Zwei Originale",
    files: [first, second],
    move: true,
  });
  const failure = await screen.runtime.runPromise(
    LocalFiles.use((local) =>
      Effect.flip(
        Effect.provideService(start, LocalFiles, {
          ...local,
          remove: (file) =>
            file.handle === second.handle
              ? Effect.fail(new LocalFileRemoveError({ cause: new Error("locked") }))
              : local.remove(file),
        }),
      ),
    ),
  );
  expect(failure._tag).toBe("LocalFileRemoveError");
  const copies = screen.files.paths();
  expect(copies).toHaveLength(2);
  await screen.until(() => expect(screen.text("source-title")).toBe(subject));
  return { screen, first, second, copies };
};

describe("a matter's sources (PBI-11)", () => {
  it("records a source classification before separate approval and keeps a reasoned correction (PBI-26)", async () => {
    const screen = await withHistory((notes) =>
      notes.seed(`${SOURCES}/Angebot.md`, sourceNote(), "Preisrahmen für die Beleuchtung."),
    );
    await screen.until(() => expect(screen.q("source-classification-open")).toBeDefined());
    await screen.click(screen.q("source-classification-open"));
    await screen.until(() =>
      expect(screen.text("source-classification-preview")).toContain(
        "Preisrahmen für die Beleuchtung.",
      ),
    );
    await choose(screen.q("source-classification-kind"), "information");
    await screen.click(screen.q("source-classification-save"));
    await screen.until(() =>
      expect(screen.text("source-classification-state")).toContain("Sachinformation"),
    );
    expect(screen.text("source-sharing-state")).toContain("Ungeprüft");
    await screen.click(screen.q("source-sharing-review"));
    await screen.until(() => expect(screen.q("source-sharing-confirm")).toBeDefined());
    await screen.click(screen.q("source-sharing-confirm"));
    await screen.until(() => expect(screen.text("source-sharing-state")).toContain("Geprüft"));

    await screen.click(screen.q("source-classification-open"));
    await choose(screen.q("source-classification-kind"), "private");
    await screen.type("source-classification-reason", "Enthält einen persönlichen Vermerk");
    await screen.click(screen.q("source-classification-save"));
    await screen.until(() =>
      expect(screen.text("source-classification-state")).toContain("Private Unterlage"),
    );
    await screen.click(screen.q("source-classification-history-open"));
    const history = screen.text("source-classification-history");
    expect(history).toContain("Sachinformation");
    expect(history).toContain("Private Unterlage");
    expect(history).toContain("Enthält einen persönlichen Vermerk");
  });

  it("captures a mail with its text and an image, filed by the rule and shown", async () => {
    const screen = await withHistory();
    expect(screen.text("matter-sources")).toContain(t.none);
    await screen.click(screen.q("source-add"));
    for (const [fieldId, value] of [
      ["source-subject", "Angebot Beleuchtung"],
      ["source-received_on", "2026-11-20"],
    ] as const) {
      const field = screen.input(fieldId);
      field.value = value;
      field.dispatchEvent(new Event("input"));
    }
    await screen.type("source-origin", "Mail der Verwaltung");
    typeSourceText(screen, "Anbei das Angebot.");
    await pickFiles(screen, [
      new File([new Uint8Array([1, 2])], "foto.JPG", { type: "image/jpeg" }),
    ]);
    const target = `${SOURCES}/AW/2026-11-20 Mail Angebot Beleuchtung.jpg`;
    await screen.until(() => expect(screen.text("source-targets")).toContain(target));
    expect((screen.q("source-move") as HTMLInputElement).disabled).toBe(true);
    expect(screen.text("source-mode")).toContain(t.form.moveUnavailable);
    await screen.click(screen.q("source-save"));
    await screen.until(() => expect(screen.q("source-form")).toBeUndefined());
    await screen.until(() => expect(screen.text("source-title")).toBe("Angebot Beleuchtung"));
    await screen.until(() => expect(screen.text("source-body")).toBe("Anbei das Angebot."));
    await screen.until(() => expect(screen.q("source-image")).toBeDefined());
    expect(screen.text("source-file")).toContain(target);
    expect(screen.files.paths()).toEqual([target]);
  });

  it("resumes a failed capture after reopening the matter without copying the original twice", async () => {
    const subject = "Unterbrochene Erfassung";
    const screen = await startForm(subject);
    const text = "Die Mail mit dem Beleg.";
    const original = "anlage.pdf";
    const target = `${SOURCES}/AW/2026-11-26 Mail ${subject}.pdf`;
    typeSourceText(screen, text);
    await pickFiles(screen, [new File([new Uint8Array([1, 2])], original)]);

    screen.notes.setFailWrites(true);
    await screen.click(screen.q("source-save"));
    await screen.until(() => expect(screen.q("source-capture-recovery")).toBeDefined());
    await screen.until(() =>
      expect(screen.q("source-capture-resume")?.getAttribute("aria-disabled")).toBeNull(),
    );
    expect(screen.text("source-capture-recovery")).toContain(subject);
    expect(screen.text("source-capture-recovery")).toContain(text);
    expect(screen.text("source-capture-originals")).toContain(original);
    expect(screen.text("source-capture-copies")).toContain(target);
    expect(screen.files.paths()).toEqual([target]);

    await screen.click(screen.q("matter-history-toggle"));
    expect(screen.q("source-capture-recovery")).toBeUndefined();
    await screen.click(screen.q("matter-history-toggle"));
    await screen.until(() =>
      expect(screen.q("source-capture-resume")?.getAttribute("aria-disabled")).toBeNull(),
    );
    expect(screen.q("source-add")).toBeUndefined();
    screen.notes.setFailWrites(false);
    await screen.click(screen.q("source-capture-resume"));
    await screen.until(() => expect(screen.q("source-capture-recovery")).toBeUndefined());
    await screen.until(() =>
      expect(screen.all("source-title").map((title) => title.textContent.trim())).toEqual([
        subject,
      ]),
    );
    expect(screen.notes.body(`${SOURCES}/${subject}.md`)).toBe(`${text}\n`);
    expect(screen.files.paths()).toEqual([target]);
  });

  it("only discards a pending capture after confirmation and preserves the copied files", async () => {
    const screen = await startForm("Abgebrochene Erfassung");
    await pickFiles(screen, [new File([new Uint8Array([5])], "beleg.pdf")]);
    screen.notes.setFailWrites(true);
    await screen.click(screen.q("source-save"));
    await screen.until(() =>
      expect(screen.q("source-capture-resume")?.getAttribute("aria-disabled")).toBeNull(),
    );
    const copies = screen.files.paths();
    expect(copies).toHaveLength(1);
    await screen.click(screen.q("source-capture-end"));
    await screen.until(() => expect(screen.q("source-capture-confirm-end")).toBeDefined());
    await screen.click(screen.q("source-capture-cancel-end"));
    expect(screen.q("source-capture-recovery")).toBeDefined();
    expect(screen.q("source-add")).toBeUndefined();
    await screen.click(screen.q("source-capture-end"));
    await screen.click(screen.q("source-capture-confirm-end"));
    await screen.until(() => expect(screen.q("source-add")).toBeDefined());
    expect(screen.q("source-capture-recovery")).toBeUndefined();
    expect(screen.files.paths()).toEqual(copies);
    expect(screen.all("source-title")).toHaveLength(0);
  });

  it("ignores an earlier file selection and blocks capture while reading a replacement", async () => {
    const screen = await startForm("Neu gewählte Datei");
    await pickFiles(screen, [new File([new Uint8Array([1])], "erste.pdf")]);
    const slow = new File([], "langsam.jpg");
    let finishRead: ((bytes: ArrayBuffer) => void) | undefined;
    Object.defineProperty(slow, "arrayBuffer", {
      value: () =>
        new Promise<ArrayBuffer>((resolve) => {
          finishRead = resolve;
        }),
    });
    selectFiles(screen, [slow]);
    await screen.click(screen.q("source-save"));
    expect(screen.q("source-form")).toBeDefined();
    expect(screen.files.paths()).toEqual([]);
    expect(screen.q("source-save")?.getAttribute("aria-disabled")).toBe("true");

    await pickFiles(screen, [new File([new Uint8Array([3])], "aktuell.png")]);
    finishRead?.(new Uint8Array([2]).buffer);
    const target = `${SOURCES}/AW/2026-11-26 Mail Neu gewählte Datei.png`;
    await screen.until(() => expect(screen.text("source-targets")).toContain(target));
    await screen.click(screen.q("source-save"));
    await screen.until(() => expect(screen.q("source-form")).toBeUndefined());
    expect(screen.files.paths()).toEqual([target]);
    expect(screen.files.bytes(target)).toEqual(new Uint8Array([3]));
  });

  it("keeps the form open after a file read fails and accepts a deliberate replacement", async () => {
    const screen = await startForm("Wieder lesbare Anlage");
    const unavailable = new File([], "nicht-lesbar.pdf");
    Object.defineProperty(unavailable, "arrayBuffer", {
      value: () => Promise.reject(new Error("Cannot read synthetic file")),
    });
    selectFiles(screen, [unavailable]);
    await screen.until(() =>
      expect(screen.text("source-form")).toContain(t.form.fileReadError.detail),
    );
    await screen.click(screen.q("source-save"));
    expect(screen.q("source-form")).toBeDefined();
    expect(screen.files.paths()).toEqual([]);
    expect(screen.all("source-title")).toHaveLength(0);

    const data = new Uint8Array([0, 7, 255]);
    await pickFiles(screen, [new File([data], "beleg.pdf")]);
    const target = `${SOURCES}/AW/2026-11-26 Mail Wieder lesbare Anlage.pdf`;
    await screen.until(() => expect(screen.text("source-targets")).toContain(target));
    await screen.click(screen.q("source-save"));
    await screen.until(() => expect(screen.text("source-title")).toBe("Wieder lesbare Anlage"));
    expect(screen.files.paths()).toEqual([target]);
    expect(screen.files.bytes(target)).toEqual(data);
  });

  it("shows a saved source and retries moving just the remaining original", async () => {
    const { screen, first, second, copies } = await withPartialMove();
    expect(screen.text("source-capture-recovery")).toContain(t.recovery.savedTitle);
    expect(screen.text("source-capture-remaining")).toBe(second.name);
    expect(screen.q("source-capture-originals")).toBeUndefined();
    expect(screen.text("source-capture-resume")).toBe(t.recovery.retryMove);
    expect(screen.localFiles.removed()).toEqual([first.handle]);

    const elsewhere = screen.q("matter-history-toggle");
    elsewhere?.focus();
    await screen.click(screen.q("source-capture-resume"));
    await screen.until(() => expect(screen.q("source-capture-recovery")).toBeUndefined());
    expect(document.activeElement).toBe(elsewhere);
    expect(screen.all("source-title")).toHaveLength(1);
    expect(screen.files.paths()).toEqual(copies);
    expect(screen.localFiles.removed()).toEqual([first.handle, second.handle]);
  });

  it("can finish a saved capture while leaving remaining originals outside", async () => {
    const { screen, first, copies } = await withPartialMove();
    expect(screen.text("source-capture-end")).toBe(t.recovery.keepOutside);
    const keep = screen.q("source-capture-end");
    keep?.focus();
    await screen.click(keep);
    await screen.until(() => expect(screen.q("source-add")).toBeDefined());
    expect(document.activeElement === screen.q("matter-history")?.querySelector("h4")).toBe(true);
    expect(screen.q("source-capture-recovery")).toBeUndefined();
    expect(screen.all("source-title")).toHaveLength(1);
    expect(screen.files.paths()).toEqual(copies);
    expect(screen.localFiles.removed()).toEqual([first.handle]);
  });

  it("refuses a source without its origin and writes nothing", async () => {
    const screen = await withHistory();
    await screen.click(screen.q("source-add"));
    await screen.type("source-subject", "Anruf");
    await screen.click(screen.q("source-save"));
    expect(screen.text("source-form")).toContain(t.missing.origin);
    expect(screen.files.paths()).toEqual([]);
  });

  it("marks an original that is gone, and shows a web link as a link", async () => {
    const screen = await withHistory((notes) =>
      notes.seed(
        `${SOURCES}/Angebot.md`,
        sourceNote({
          link: "https://portal.example.org/nachricht/7",
          files: ["[[WEG Manager/Quellen/AW/fehlt.pdf]]"],
        }),
        "Text der Nachricht\n",
      ),
    );
    await screen.until(() => expect(screen.q("source-missing")).toBeDefined());
    expect(screen.text("source-missing")).toBe(t.missingFile);
    expect(screen.q("source-open")).toBeUndefined();
    const link = screen.q("source-link") as HTMLAnchorElement;
    expect(link.href).toBe("https://portal.example.org/nachricht/7");
    expect(screen.text("source-body")).toBe("Text der Nachricht");
  });

  it("opens an original in Obsidian", async () => {
    const screen = await withHistory((notes) =>
      notes.seed(
        `${SOURCES}/Angebot.md`,
        sourceNote({ files: ["[[WEG Manager/Quellen/AW/Angebot.pdf]]"] }),
      ),
    );
    screen.files.seed("WEG Manager/Quellen/AW/Angebot.pdf");
    await screen.click(screen.q("matter-history-toggle"));
    await screen.click(screen.q("matter-history-toggle"));
    await screen.until(() => expect(screen.q("source-open")).toBeDefined());
    await screen.click(screen.q("source-open"));
    await screen.until(() =>
      expect(screen.files.opened()).toEqual(["WEG Manager/Quellen/AW/Angebot.pdf"]),
    );
  });
});
