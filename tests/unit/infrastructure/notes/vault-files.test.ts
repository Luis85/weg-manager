import { assert, describe, it } from "@effect/vitest";
import { Effect, type Layer } from "effect";
import { vi } from "vitest";
import { NoteNotFoundError, VaultFiles, sha256 } from "../../../../src/application/notes";
import { formatOutput } from "../../../../src/domain/outbox";
import { memoryVaultFiles } from "../../../../src/infrastructure/memory/notes";
import { vaultFilesLayer } from "../../../../src/infrastructure/obsidian/notes/vault-files";
import { App } from "../../../support/obsidian";
import { asObsidian } from "../../../support/obsidian/real";

vi.mock("obsidian", () => import("@test/obsidian"));

type Fixture = {
  readonly layer: Layer.Layer<VaultFiles>;
  /** Puts a file there from outside, as a person would. */
  readonly seed: (path: string) => Promise<void>;
};

const onDouble = (): Fixture => {
  const app = new App();
  return {
    layer: vaultFilesLayer(asObsidian(app)),
    seed: async (path) => {
      const folder = path.slice(0, path.lastIndexOf("/"));
      if (app.vault.getFolderByPath(folder) === null) await app.vault.createFolder(folder);
      app.vault.seedFile(path, "x");
    },
  };
};

const inMemory = (): Fixture => {
  const files = memoryVaultFiles();
  return { layer: files.layer, seed: (path) => Promise.resolve(files.seed(path)) };
};

const BYTES = new Uint8Array([37, 80, 68, 70]);

/** What every `VaultFiles` adapter promises (ADR 0007, amendment 26.11.2026). */
const vaultFilesContract = (name: string, make: () => Fixture) => {
  describe(`VaultFiles contract: ${name}`, () => {
    it.effect("reads the exact selected original without sharing mutable bytes", () => {
      const fixture = make();
      return Effect.gen(function* () {
        const files = yield* VaultFiles;
        const binary = new Uint8Array([0, 255, 128, 7]);
        const path = yield* files.write("Q", "Angebot.pdf", binary);
        const read = yield* files.read(path);
        assert.deepStrictEqual(read, binary);
        assert.isDefined(read);
        read.fill(0);
        assert.deepStrictEqual(yield* files.read(path), binary);
        assert.isUndefined(yield* files.read("Q/Fehlt.pdf"));
      }).pipe(Effect.provide(fixture.layer));
    });

    it.effect("writes a new file into a missing folder and finds it", () => {
      const fixture = make();
      return Effect.gen(function* () {
        const files = yield* VaultFiles;
        const path = yield* files.write(
          "WEG Manager/Quellen/AW",
          "2026-11-26 Mail Licht.pdf",
          BYTES,
        );
        assert.strictEqual(path, "WEG Manager/Quellen/AW/2026-11-26 Mail Licht.pdf");
        assert.isTrue(yield* files.exists(path));
        assert.isFalse(yield* files.exists("WEG Manager/Quellen/AW/fehlt.pdf"));
        assert.isDefined(yield* files.resourceUrl(path));
        assert.isUndefined(yield* files.resourceUrl("WEG Manager/Quellen/AW/fehlt.pdf"));
      }).pipe(Effect.provide(fixture.layer));
    });

    it.effect("never overwrites: a taken name gets (2) before the extension", () => {
      const fixture = make();
      return Effect.gen(function* () {
        yield* Effect.promise(() => fixture.seed("Q/Angebot.pdf"));
        const files = yield* VaultFiles;
        assert.strictEqual(yield* files.freePath("Q", "Angebot.pdf"), "Q/Angebot (2).pdf");
        assert.strictEqual(
          yield* files.freePath("Q", "Angebot.pdf", ["Q/Angebot (2).pdf"]),
          "Q/Angebot (3).pdf",
        );
        assert.strictEqual(yield* files.write("Q", "angebot.PDF", BYTES), "Q/angebot (2).PDF");
        assert.strictEqual(yield* files.write("Q", "Angebot.pdf", BYTES), "Q/Angebot (3).pdf");
      }).pipe(Effect.provide(fixture.layer));
    });

    it.effect("refuses a name with a character no file name may hold", () => {
      const fixture = make();
      return Effect.gen(function* () {
        const files = yield* VaultFiles;
        const error = yield* Effect.flip(files.write("Q", "a:b.pdf", BYTES));
        assert.strictEqual(error._tag, "InvalidNoteNameError");
      }).pipe(Effect.provide(fixture.layer));
    });

    it.effect("resolves a link as Obsidian does: full path, or the name after a rename", () => {
      const fixture = make();
      return Effect.gen(function* () {
        yield* Effect.promise(() => fixture.seed("Q/AW/Angebot.pdf"));
        const files = yield* VaultFiles;
        assert.strictEqual(
          yield* files.resolve("Q/AW/Angebot.pdf", "Q/Quelle.md"),
          "Q/AW/Angebot.pdf",
        );
        assert.strictEqual(yield* files.resolve("Angebot.pdf", "Q/Quelle.md"), "Q/AW/Angebot.pdf");
        assert.isUndefined(yield* files.resolve("Fehlt.pdf", "Q/Quelle.md"));
      }).pipe(Effect.provide(fixture.layer));
    });

    it.effect("opens only a file that is there", () => {
      const fixture = make();
      return Effect.gen(function* () {
        const files = yield* VaultFiles;
        const error = yield* Effect.flip(files.open("Q/fehlt.png"));
        assert.instanceOf(error, NoteNotFoundError);
      }).pipe(Effect.provide(fixture.layer));
    });
  });
};

vaultFilesContract("in memory", inMemory);
vaultFilesContract("Obsidian (double)", onDouble);

describe("Obsidian original removal", () => {
  it.effect("keeps output literals separate from managed attachments and real body links", () => {
    const app = new App();
    const path = "Beleg.pdf";
    const frontmatter = `---\nschema: weg-manager.output/v1\nattachment_paths: [${path}]\n---\n`;
    const link = `![[${path}]]\n`;
    const body = formatOutput(
      {
        communityLabel: "Hof",
        recipientLabel: "Verwaltung",
        asOf: "2026-12-01",
        sections: [{ id: "text", label: "Abschnitt", text: `\`\`\`\n${link}[Datei](${path})` }],
      },
      { title: "Ausgabe", community: "Gemeinschaft", recipient: "Empfänger", asOf: "Stand" },
    );
    app.vault.seedFile(path, "x");
    app.vault.seedFile("Literal.md", frontmatter + body);
    app.vault.seedFile("Davor.md", frontmatter + link + body);
    app.vault.seedFile("Danach.md", frontmatter + body + link);
    app.vault.seedFile("Dazwischen.md", frontmatter + body + link + body);
    return Effect.gen(function* () {
      const files = yield* VaultFiles;
      assert.sameDeepMembers(
        [...(yield* files.originalBacklinks(path))],
        [
          { notePath: "Literal.md", property: "attachment_paths" },
          { notePath: "Davor.md", property: "attachment_paths" },
          { notePath: "Davor.md" },
          { notePath: "Danach.md", property: "attachment_paths" },
          { notePath: "Danach.md" },
          { notePath: "Dazwischen.md", property: "attachment_paths" },
          { notePath: "Dazwischen.md" },
        ],
      );
    }).pipe(Effect.provide(vaultFilesLayer(asObsidian(app))));
  });

  it.effect("detects current property and body links independently of the metadata cache", () => {
    const app = new App();
    const path = "Privat Datei.pdf";
    const notes = [
      "Eigenschaft.md",
      "Einbettung.md",
      "Zeiger.md",
      "Markierung.md",
      "Klammern.md",
      "Kaputt.md",
    ];
    notes.forEach((entry) => app.metadataCache.withholdIndex(entry));
    app.vault.seedFile(path, "x");
    app.vault.seedFile("Privat(2).pdf", "y");
    app.vault.seedFile("Eigenschaft.md", '---\nfiles: ["[[Privat Datei.pdf|Anlage]]"]\n---\n');
    app.vault.seedFile("Einbettung.md", "![[Privat Datei.pdf#page=2]]\n");
    app.vault.seedFile("Zeiger.md", "[Anlage](Privat%20Datei.pdf)\n");
    app.vault.seedFile("Markierung.md", "[Anlage][Nachweis]\n\n[Nachweis]: <Privat Datei.pdf>\n");
    app.vault.seedFile("Klammern.md", "[Anlage](Privat\\(2\\).pdf)\n");
    app.vault.seedFile("Kaputt.md", `---\nfiles: [${path}\n---\n`);
    return Effect.gen(function* () {
      const files = yield* VaultFiles;
      assert.sameDeepMembers(
        [...(yield* files.originalBacklinks(path))],
        [
          { notePath: "Eigenschaft.md", property: "files" },
          { notePath: "Einbettung.md" },
          { notePath: "Zeiger.md" },
          { notePath: "Markierung.md" },
          { notePath: "Kaputt.md" },
        ],
      );
      assert.deepEqual(yield* files.originalBacklinks("Privat(2).pdf"), [
        { notePath: "Klammern.md" },
      ]);
    }).pipe(Effect.provide(vaultFilesLayer(asObsidian(app))));
  });

  it.effect("requests the recoverable local trash with the exact binary proof", () => {
    const app = new App();
    const localTrash = vi.fn<(path: string) => Promise<void>>((path) => {
      app.vault.vanish(path);
      return Promise.resolve();
    });
    Object.assign(app.vault.adapter, { trashLocal: localTrash });
    app.vault.setConfig("trashOption", "none");
    return Effect.gen(function* () {
      const files = yield* VaultFiles;
      const path = yield* files.write("Q", "Anlage.pdf", BYTES);
      assert.isFalse(yield* files.trashOriginal(path, yield* sha256(Uint8Array.of(1))));
      assert.isTrue(yield* files.trashOriginal(path, yield* sha256(BYTES)));
      assert.deepEqual(localTrash.mock.calls, [[path]]);
      const listedFile = app.vault.getFileByPath(path);
      if (listedFile === null) throw new Error("Missing stale test item.");
      assert.isFalse(yield* files.exists(path));
      assert.isUndefined(yield* files.read(path));
      assert.isUndefined(yield* files.resourceUrl(path));
      assert.isUndefined(yield* files.resolve(path, "Notiz.md"));
      assert.instanceOf(yield* Effect.flip(files.open(path)), NoteNotFoundError);
      app.vault.remove(listedFile);
      assert.strictEqual(yield* files.write("Q", "Anlage.pdf", BYTES), path);
      assert.isTrue(yield* files.exists(path));
    }).pipe(Effect.provide(vaultFilesLayer(asObsidian(app))));
  });

  it.effect("refuses to trash a missing path or a Markdown note as an original", () => {
    const app = new App();
    app.vault.seedFile("Notiz.md", "Text");
    return Effect.gen(function* () {
      const files = yield* VaultFiles;
      const digest = yield* sha256(new TextEncoder().encode("Text"));
      assert.isFalse(yield* files.trashOriginal("Fehlt.pdf", digest));
      assert.isFalse(yield* files.trashOriginal("Notiz.md", digest));
      assert.isTrue(yield* files.exists("Notiz.md"));
    }).pipe(Effect.provide(vaultFilesLayer(asObsidian(app))));
  });
});
