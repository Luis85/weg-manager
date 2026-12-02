import { assert, describe, it } from "@effect/vitest";
import { Effect, type Layer } from "effect";
import { posix } from "node:path";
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

    it.effect("restores exact nested paths and bytes without replacing or suffixing a file", () => {
      const fixture = make();
      return Effect.gen(function* () {
        const files = yield* VaultFiles;
        const path = "WEG Manager/Quellen/Foto (2).png";
        const view = Buffer.from([8, ...BYTES, 9]).subarray(1, -1);
        assert.strictEqual(yield* files.restoreTarget(path), "missing");
        yield* files.restoreFile(path, view);
        view.fill(0);
        assert.strictEqual(yield* files.restoreTarget(path), "file");
        const collision = yield* Effect.flip(files.restoreFile(path, Uint8Array.of(7)));
        assert.strictEqual(collision._tag, "NotePathTakenError");
        assert.deepEqual(yield* files.read(path), BYTES);
        assert.deepEqual(yield* files.listPaths, [path]);
        assert.isTrue(yield* files.hasOnlyVisiblePaths(new Set([path])));
        assert.isFalse(yield* files.hasOnlyVisiblePaths(new Set()));
      }).pipe(Effect.provide(fixture.layer));
    });

    it.effect("blocks hidden, escaping, folded and incompatible restore paths", () => {
      const fixture = make();
      return Effect.gen(function* () {
        yield* Effect.promise(() => fixture.seed("Hof/Süden/Anlage.pdf"));
        const files = yield* VaultFiles;
        const blocked = [
          "Hof/Süden",
          "Hof/Süden/Anlage.pdf/Kind",
          "hof/Süden/Neu.pdf",
          "Hof/Su\u0308den/Neu.pdf",
          "Hof/Süden/anlage.pdf",
          "Hof/../Ausserhalb.md",
          "Hof/.intern/Notiz.md",
          "Hof\\Gemischt.md",
          ".obsidian/app.json",
        ];
        const states = yield* Effect.forEach(blocked, (path) => files.restoreTarget(path));
        assert.deepEqual(
          states,
          blocked.map(() => "blocked"),
        );
        const failure = yield* Effect.flip(files.restoreFile("hof/Süden/Neu.pdf", BYTES));
        assert.strictEqual(failure._tag, "NotePathTakenError");
        assert.deepEqual(yield* files.listPaths, ["Hof/Süden/Anlage.pdf"]);
      }).pipe(Effect.provide(fixture.layer));
    });
  });
};

vaultFilesContract("in memory", inMemory);
vaultFilesContract("Obsidian (double)", onDouble);

const stat = (type: "file" | "folder") => ({ type, ctime: 0, mtime: 0, size: 0 });

describe("Obsidian exact restore paths", () => {
  it.effect("checks custom configuration and unindexed file and folder ancestors", () => {
    const app = new App();
    const liveNames = { files: ["Besetzt.pdf", "Wurzel"], folders: ["Noch nicht geladen"] };
    Object.assign(app.vault, { configDir: "Obsidian Daten" });
    Object.assign(app.vault.adapter, {
      list: () => Promise.resolve(liveNames),
      stat: (path: string) => {
        if (liveNames.files.includes(path)) return Promise.resolve(stat("file"));
        if (liveNames.folders.includes(path)) return Promise.resolve(stat("folder"));
        return Promise.resolve(null);
      },
    });
    return Effect.gen(function* () {
      const files = yield* VaultFiles;
      const paths = [
        "Obsidian Daten/app.json",
        "OBSIdIAN DATEN/app.json",
        "besetzt.pdf",
        "Besetzt.pdf",
        "Wurzel/Kind.md",
        "Noch nicht geladen/Neu.md",
      ];
      assert.deepEqual(
        yield* Effect.forEach(paths, (path) => files.restoreTarget(path)),
        paths.map(() => "blocked"),
      );
      assert.strictEqual(yield* files.restoreTarget("Neu.md"), "missing");
      assert.isFalse(yield* files.hasOnlyVisiblePaths(new Set(["Neu.md"])));
      const failure = yield* Effect.flip(files.restoreFile("Besetzt.pdf", BYTES));
      assert.strictEqual(failure._tag, "NotePathTakenError");
      assert.sameMembers(
        app.vault.getFiles().map(({ path }) => path),
        [],
      );
    }).pipe(Effect.provide(vaultFilesLayer(asObsidian(app))));
  });

  it.effect("walks live folders and skips the configuration and local trash", () => {
    const app = new App();
    Object.assign(app.vault, { configDir: "Obsidian Daten" });
    const list = vi.spyOn(app.vault.adapter, "list").mockImplementation((path) => {
      if (path === "")
        return Promise.resolve({ files: [], folders: ["Obsidian Daten", ".trash", "Neu"] });
      if (path === "Neu") {
        return Promise.resolve({ files: ["Neu/Besetzt.MD", "Neu/Anlage.pdf"], folders: [] });
      }
      return Promise.reject(new Error("Unexpected folder traversal."));
    });
    return Effect.gen(function* () {
      const files = yield* VaultFiles;
      assert.isTrue(
        yield* files.hasOnlyVisiblePaths(new Set(["Neu/Besetzt.MD", "Neu/Anlage.pdf"])),
      );
      assert.isFalse(yield* files.hasOnlyVisiblePaths(new Set(["Neu/Besetzt.MD"])));
      assert.isTrue(yield* files.hasOnlyVisiblePaths(new Set(["Neu/Besetzt.MD"]), "markdown"));
      assert.isFalse(yield* files.hasOnlyVisiblePaths(new Set(["Neu/Fehlt.md"]), "markdown"));
      assert.deepEqual(list.mock.calls, [
        [""],
        ["Neu"],
        [""],
        ["Neu"],
        [""],
        ["Neu"],
        [""],
        ["Neu"],
      ]);
    }).pipe(Effect.provide(vaultFilesLayer(asObsidian(app))));
  });

  it.effect("refuses an indexed file or ancestor that desktop lstat reports as a link", () => {
    const app = new App();
    const base = "/example-vault";
    const linked = [base + "/Verweis", base + "/Verweis.pdf"];
    const lstat = vi.fn<(path: string) => Promise<object>>((path) =>
      Promise.resolve({
        isDirectory: () => path === base || path === linked[0],
        isFile: () => path === linked[1],
        isSymbolicLink: () => linked.includes(path),
      }),
    );
    Object.assign(app.vault.adapter, { getBasePath: () => base });
    return Effect.gen(function* () {
      vi.stubGlobal("window", {
        require: (module: string) => (module === "fs" ? { promises: { lstat } } : posix),
      });
      try {
        yield* Effect.promise(() => app.vault.createFolder("Verweis"));
        app.vault.seedFile("Verweis.pdf", "andere Datei");
        const files = yield* VaultFiles;
        assert.strictEqual(yield* files.restoreTarget("Verweis/Neu.md"), "blocked");
        assert.strictEqual(yield* files.restoreTarget("Verweis.pdf"), "blocked");
        assert.isFalse(yield* files.hasOnlyVisiblePaths(new Set(["Verweis.pdf"])));
        assert.isTrue(yield* files.hasOnlyVisiblePaths(new Set(), "markdown"));
        const failure = yield* Effect.flip(files.restoreFile("Verweis/Neu.md", BYTES));
        assert.strictEqual(failure._tag, "NotePathTakenError");
        assert.includeDeepMembers(lstat.mock.calls, [[base], ...linked.map((path) => [path])]);
        assert.deepEqual(yield* files.listPaths, ["Verweis.pdf"]);
      } finally {
        vi.unstubAllGlobals();
      }
    }).pipe(Effect.provide(vaultFilesLayer(asObsidian(app))));
  });

  it.effect("reports a file that appears at the final create as occupied", () => {
    const app = new App();
    const create = app.vault.createBinary.bind(app.vault);
    vi.spyOn(app.vault, "createBinary").mockImplementationOnce((path, bytes) => {
      app.vault.seedFile(path, "Fremde Datei");
      return create(path, bytes);
    });
    return Effect.gen(function* () {
      const files = yield* VaultFiles;
      const path = "Neu.md";
      assert.strictEqual(yield* files.restoreTarget(path), "missing");
      const failure = yield* Effect.flip(files.restoreFile(path, BYTES));
      assert.strictEqual(failure._tag, "NotePathTakenError");
      assert.strictEqual(new TextDecoder().decode(yield* files.read(path)), "Fremde Datei");
    }).pipe(Effect.provide(vaultFilesLayer(asObsidian(app))));
  });
});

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
