import { Effect, Layer } from "effect";
import { strFromU8, strToU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import {
  readWorkspaceBackup,
  saveWorkspaceBackup,
  VaultFiles,
} from "../../../../src/application/notes";
import { testAdapters } from "../../../support/adapters";

const ROOT = "WEG Manager";
const NOTE = `${ROOT}/Kaputt.md`;
const SOURCE = "Verschoben/Quelle.md";
const DOCUMENT = "Belege/Öl.pdf";
const OUTPUT = "Verschoben/Ausgabe.md";
const OTHER_DOCUMENT = "Belege/Anlage.txt";
const BROKEN = Uint8Array.of(0xef, 0xbb, 0xbf, ...strToU8("---\r\nunknown: [\r\n---\r\nText\r\n"));
const BACKUPS = `${ROOT}/Sicherungen/`;

const fixture = () => {
  const host = testAdapters({ today: "2026-12-01" });
  host.files.seed(NOTE, BROKEN);
  host.files.seed(
    SOURCE,
    strToU8(
      '---\nschema: weg-manager.source/v1\nfiles: ["[[Öl.pdf|Beleg]]", "[[Fehlt.pdf#Eins|Fehlend]]"]\n---\nSource bytes\n',
    ),
  );
  host.files.seed(
    OUTPUT,
    strToU8(
      `---\nschema: weg-manager.output/v1\nattachment_paths: ["${OTHER_DOCUMENT}", "Andere/Fehlt.txt"]\n---\nOutput bytes\n`,
    ),
  );
  host.files.seed(DOCUMENT, Uint8Array.of(3, 0, 255));
  host.files.seed(OTHER_DOCUMENT, Uint8Array.of(9));
  host.files.seed(`${ROOT}/Sicherungen/altes.zip`);
  host.files.seed(`${ROOT}/Ausgabepakete/ausgabe.zip`);
  host.files.seed(`${ROOT}/Ausgabepakete/README.md`, strToU8("Anmerkungen"));
  host.files.seed(".obsidian/plugins/weg-manager/data.json");
  host.files.seed(`${ROOT}/.trash/Alt.md`);
  host.files.seed("Privat/Nicht beteiligt.md");
  host.notes.seed(SOURCE, {
    schema: "weg-manager.source/v1",
    files: ["[[Öl.pdf|Beleg]]", "[[Fehlt.pdf#Eins|Fehlend]]"],
  });
  host.notes.seed(OUTPUT, {
    schema: "weg-manager.output/v1",
    attachment_paths: [OTHER_DOCUMENT, "Andere/Fehlt.txt"],
  });
  const layer = appServicesLayer(host.adapters, { language: "de", developmentMode: false });
  return { ...host, layer };
};

describe("workspace backup", () => {
  it("refuses a selection that cannot be restored at distinct portable paths", async () => {
    const { layer, files } = fixture();
    files.seed(`${ROOT}/Fotos/A.md`);
    files.seed(`${ROOT}/fotos/B.md`);
    const before = files.paths();
    await expect(
      Effect.runPromise(
        Effect.flip(Effect.flatMap(readWorkspaceBackup, saveWorkspaceBackup)).pipe(
          Effect.provide(layer),
        ),
      ),
    ).resolves.toMatchObject({ _tag: "InvalidArchiveError" });
    expect(files.paths()).toEqual(before);
  });

  it("previews workspace bytes, moved records and exact references, without writing", async () => {
    const { layer, files } = fixture();
    const before = files.paths();
    const preview = await Effect.runPromise(readWorkspaceBackup.pipe(Effect.provide(layer)));

    expect(preview).toEqual({
      root: ROOT,
      files: [
        DOCUMENT,
        OTHER_DOCUMENT,
        OUTPUT,
        SOURCE,
        `${ROOT}/Ausgabepakete/README.md`,
        NOTE,
      ].toSorted(),
      missing: [
        { from: OUTPUT, target: "Andere/Fehlt.txt" },
        { from: SOURCE, target: "Fehlt.pdf" },
      ],
    });
    expect(files.paths()).toEqual(before);
  });

  it("writes a separate ZIP with raw Markdown, originals and a manifest of gaps", async () => {
    const { layer, files } = fixture();
    const result = await Effect.runPromise(
      Effect.flatMap(readWorkspaceBackup, saveWorkspaceBackup).pipe(Effect.provide(layer)),
    );
    expect(result.path).toBe(`${BACKUPS}WEG-Manager-2026-12-01.zip`);
    const bytes = files.bytes(result.path);
    if (bytes === undefined) throw new Error("Missing test ZIP");
    const archive = unzipSync(bytes);
    expect(archive["files/00000001.bin"]).toEqual(Uint8Array.of(9));
    expect(archive["files/00000002.bin"]).toEqual(Uint8Array.of(3, 0, 255));
    expect(archive["files/00000006.md"]).toEqual(BROKEN);
    expect(Object.keys(archive)).toHaveLength(7);
    const manifest = archive["backup-manifest.json"];
    if (manifest === undefined) throw new Error("Missing test manifest");
    const decoded: unknown = JSON.parse(strFromU8(manifest));
    expect(decoded).toMatchObject({
      schema: "weg-manager.backup/v1",
      root_folder: ROOT,
      created_on: "2026-12-01",
      missing_references: [
        { from: OUTPUT, target: "Andere/Fehlt.txt" },
        { from: SOURCE, target: "Fehlt.pdf" },
      ],
    });
    const data = decoded as {
      files: { path: string; entry: string; size: number; sha256: string }[];
    };
    const exactNote = data.files.find(({ path }) => path === NOTE);
    expect(exactNote).toMatchObject({
      path: NOTE,
      entry: "files/00000006.md",
      size: BROKEN.length,
    });
    expect(exactNote?.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(files.bytes(NOTE)).toEqual(BROKEN);
  });

  it("uses live Markdown when the metadata cache still lists old references", async () => {
    const { layer, files, notes } = fixture();
    const current = "Belege/Frisch.pdf";
    files.seed(current);
    files.seed(
      SOURCE,
      strToU8(`---\nschema: weg-manager.source/v1\nfiles: ["[[Frisch.pdf]]"]\n---\nQuelle\n`),
    );
    notes.seed(SOURCE, { schema: "weg-manager.source/v1", files: ["[[Öl.pdf]]"] });
    const moved = "Gerade verschoben/Fassung.md";
    files.seed(moved, strToU8("---\nschema: weg-manager.source/v1\n---\nNoch nicht im Cache\n"));

    const preview = await Effect.runPromise(readWorkspaceBackup.pipe(Effect.provide(layer)));
    expect(preview.files).toContain(current);
    expect(preview.files).toContain(moved);
    expect(preview.files).not.toContain(DOCUMENT);
    expect(preview.missing.map(({ target }) => target)).not.toContain("Frisch.pdf");
  });

  it("uses the vault's link resolution before a matching root file", async () => {
    const host = fixture();
    const resolved = "Belege/Kollision.pdf";
    host.files.seed(resolved);
    host.files.seed("Kollision.pdf");
    host.files.seed(
      SOURCE,
      strToU8('---\nschema: weg-manager.source/v1\nfiles: ["[[Kollision.pdf]]"]\n---\n'),
    );
    const resolvedFiles = Layer.effect(
      VaultFiles,
      Effect.map(VaultFiles, (vault) =>
        VaultFiles.of({
          ...vault,
          resolve: (target, from) =>
            target === "Kollision.pdf" && from === SOURCE
              ? Effect.succeed(resolved)
              : vault.resolve(target, from),
        }),
      ),
    ).pipe(Layer.provide(host.adapters.vaultFiles));
    const layer = appServicesLayer(
      { ...host.adapters, vaultFiles: resolvedFiles },
      {
        language: "de",
        developmentMode: false,
      },
    );
    const preview = await Effect.runPromise(readWorkspaceBackup.pipe(Effect.provide(layer)));

    expect(preview.files).toContain(resolved);
    expect(preview.files).not.toContain("Kollision.pdf");
  });

  it("confines the folder scope to the vault spelling when there are two aliases", async () => {
    const { layer, files } = fixture();
    files.seed("weg manager/Unbeteiligte Notiz.md");

    const preview = await Effect.runPromise(readWorkspaceBackup.pipe(Effect.provide(layer)));
    expect(preview.files).toContain(NOTE);
    expect(preview.files).not.toContain("weg manager/Unbeteiligte Notiz.md");
  });

  it.each([SOURCE, NOTE])(
    "rejects briefly changed managed bytes in %s even if the scope returns",
    async (transientPath) => {
      const host = fixture();
      const temporary = strToU8(
        '---\nschema: weg-manager.source/v1\nfiles: ["[[Zwischenstand.pdf]]"]\n---\n',
      );
      let reads = 0;
      const racingFiles = Layer.effect(
        VaultFiles,
        Effect.map(VaultFiles, (vault) =>
          VaultFiles.of({
            ...vault,
            read: (path) =>
              path === transientPath && ++reads === 3
                ? Effect.succeed(temporary)
                : vault.read(path),
          }),
        ),
      ).pipe(Layer.provide(host.adapters.vaultFiles));
      const layer = appServicesLayer(
        { ...host.adapters, vaultFiles: racingFiles },
        {
          language: "de",
          developmentMode: false,
        },
      );
      const preview = await Effect.runPromise(readWorkspaceBackup.pipe(Effect.provide(layer)));

      await expect(
        Effect.runPromise(saveWorkspaceBackup(preview).pipe(Effect.provide(layer))),
      ).rejects.toMatchObject({
        _tag: "WorkspaceBackupChangedError",
      });
      expect(host.files.paths().filter((path) => path.startsWith(BACKUPS))).toEqual([
        `${BACKUPS}altes.zip`,
      ]);
    },
  );

  it("rejects a changed preview and an empty workspace without creating an archive", async () => {
    const { layer, files } = fixture();
    const preview = await Effect.runPromise(readWorkspaceBackup.pipe(Effect.provide(layer)));
    files.remove(DOCUMENT);
    await expect(
      Effect.runPromise(saveWorkspaceBackup(preview).pipe(Effect.provide(layer))),
    ).rejects.toMatchObject({
      _tag: "WorkspaceBackupChangedError",
    });
    expect(files.paths().filter((path) => path.startsWith(BACKUPS))).toEqual([
      `${BACKUPS}altes.zip`,
    ]);

    const empty = testAdapters();
    const emptyLayer = appServicesLayer(empty.adapters, { language: "de", developmentMode: false });
    await expect(
      Effect.runPromise(
        Effect.flatMap(readWorkspaceBackup, saveWorkspaceBackup).pipe(Effect.provide(emptyLayer)),
      ),
    ).rejects.toMatchObject({ _tag: "WorkspaceBackupEmptyError" });
    expect(empty.files.paths()).toEqual([]);
  });
});
