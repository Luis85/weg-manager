import { Effect } from "effect";
import { strToU8, zipSync } from "fflate";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { readBackupArchive } from "../../../../src/application/notes/workspace-restore-archive";
import { zipArchive } from "../../../../src/application/notes/zip-archive";

const root = "WEG Manager";
const day = "2026-12-01";
const note = "WEG Manager/Quellen/Öl.md";
const original = "Extern/Beleg.pdf";
const markdown = Uint8Array.of(
  0xef,
  0xbb,
  0xbf,
  ...strToU8("---\r\nunknown: true\r\n---\r\nText\r\n"),
);
const binary = Uint8Array.of(9, 0, 7, 255);
const manifestPath = "backup-manifest.json";
const noteEntry = "files/00000001.md";
const originalEntry = "files/00000002.bin";
const gaps = [{ from: note, target: "Fehlt.pdf" }];

const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const file = (path: string, entry: string, bytes: Uint8Array) => ({
  path,
  entry,
  size: bytes.length,
  sha256: digest(bytes),
});

const manifest = {
  schema: "weg-manager.backup/v1",
  root_folder: root,
  created_on: day,
  files: [file(note, noteEntry, markdown), file(original, originalEntry, binary)],
  missing_references: gaps,
};
const notePayload = { path: noteEntry, bytes: markdown };
const payload = [notePayload, { path: originalEntry, bytes: binary }];

const archived = (fields: Readonly<Record<string, unknown>> = {}, entries = payload) =>
  Effect.runPromise(
    zipArchive([
      { path: manifestPath, bytes: strToU8(JSON.stringify({ ...manifest, ...fields })) },
      ...entries,
    ]),
  );

const invalidTag = async (archive: Uint8Array) => {
  const failure = await Effect.runPromise(Effect.flip(readBackupArchive(archive)));
  return failure._tag;
};

const invalidText = (bytes: Uint8Array) =>
  Effect.runPromise(zipArchive([{ path: manifestPath, bytes }, ...payload]));

type ArchiveHeaders = {
  readonly central: number;
  readonly local: number;
};
type HeaderChange = (view: DataView, headers: ArchiveHeaders) => void;

const damagedArchive = async (change: HeaderChange, entries = payload) => {
  const bytes = await archived({}, entries);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const firstCentral = view.getUint32(bytes.length - 22 + 16, true);
  const central = firstCentral + 46 + view.getUint16(firstCentral + 28, true);
  const local = view.getUint32(central + 42, true);
  change(view, { central, local });
  return bytes;
};

const badHeaders: readonly [string, HeaderChange][] = [
  ["local signature", (view, { local }) => view.setUint32(local, 0, true)],
  ["central signature", (view, { central }) => view.setUint32(central, 0, true)],
  [
    "local CRC",
    (view, { local }) => view.setUint32(local + 14, view.getUint32(local + 14, true) ^ 1, true),
  ],
  [
    "central CRC",
    (view, { central }) =>
      view.setUint32(central + 16, view.getUint32(central + 16, true) ^ 1, true),
  ],
  [
    "matching invalid CRC",
    (view, { central, local }) => {
      const invalidCrc = view.getUint32(local + 14, true) ^ 1;
      view.setUint32(local + 14, invalidCrc, true);
      view.setUint32(central + 16, invalidCrc, true);
    },
  ],
  [
    "encryption flag",
    (view, { central, local }) => {
      view.setUint16(local + 6, 1, true);
      view.setUint16(central + 8, 1, true);
    },
  ],
  [
    "streaming flag",
    (view, { central, local }) => {
      view.setUint16(local + 6, 8, true);
      view.setUint16(central + 8, 8, true);
    },
  ],
  ["local filename", (view, { local }) => view.setUint8(local + 30, 0x78)],
  ["local filename size", (view, { local }) => view.setUint16(local + 26, 0, true)],
  ["local size", (view, { local }) => view.setUint32(local + 18, 0, true)],
  ["overlapping offsets", (view, { central }) => view.setUint32(central + 42, 0, true)],
  ["directory overrun", (view, { central }) => view.setUint16(central + 28, 0xffff, true)],
  [
    "payload overrun",
    (view, { central, local }) => {
      view.setUint32(central + 20, view.byteLength, true);
      view.setUint32(central + 24, view.byteLength, true);
      view.setUint32(local + 18, view.byteLength, true);
      view.setUint32(local + 22, view.byteLength, true);
    },
  ],
];

const duplicateEntries = () =>
  damagedArchive(
    (view, { central, local }) => {
      const lastDigit = noteEntry.indexOf("1");
      view.setUint8(central + 46 + lastDigit, 0x31);
      view.setUint8(local + 30 + lastDigit, 0x31);
    },
    [{ path: "files/00000003.md", bytes: markdown }, ...payload],
  );

describe("workspace backup archive decoder", () => {
  it("verifies the manifest and preserves raw Markdown, binary bytes and unresolved references", async () => {
    const archive = await archived();
    const result = await Effect.runPromise(readBackupArchive(archive));
    expect(result).toEqual({
      root,
      createdOn: day,
      digest: digest(archive),
      missing: gaps,
      files: [
        { path: note, bytes: markdown, sha256: digest(markdown) },
        { path: original, bytes: binary, sha256: digest(binary) },
      ],
    });
  });

  it("rejects malformed or truncated ZIP bytes", async () => {
    const archive = await archived();
    expect(await invalidTag(strToU8("not a ZIP file"))).toBe("InvalidArchiveError");
    expect(await invalidTag(archive.slice(0, -5))).toBe("InvalidArchiveError");
  });

  it.each(badHeaders)("rejects an invalid ZIP %s", async (_label, change) => {
    expect(await invalidTag(await damagedArchive(change))).toBe("InvalidArchiveError");
  });

  it("verifies the manifest CRC even when the changed bytes are still valid JSON", async () => {
    const archive = await damagedArchive((view) => {
      const start = 30 + view.getUint16(26, true) + view.getUint16(28, true);
      const size = view.getUint32(18, true);
      const contents = new Uint8Array(view.buffer, view.byteOffset + start, size);
      const date = contents.findIndex(
        (byte, index) =>
          byte === 0x32 &&
          new TextDecoder().decode(contents.subarray(index, index + day.length)) === day,
      );
      if (date === -1) throw new Error("Missing date in fixture");
      view.setUint8(start + date + day.length - 1, 0x32);
    });
    expect(await invalidTag(archive)).toBe("InvalidArchiveError");
  });

  it("rejects compressed and duplicated ZIP entries", async () => {
    const compressed = zipSync(
      {
        [manifestPath]: strToU8(JSON.stringify(manifest)),
        [noteEntry]: markdown,
        [originalEntry]: binary,
      },
      { level: 1 },
    );
    expect(await invalidTag(compressed)).toBe("InvalidArchiveError");
    expect(await invalidTag(await duplicateEntries())).toBe("InvalidArchiveError");
  });

  it("checks the exact manifest and ZIP entry sets", async () => {
    expect(await invalidTag(await archived({}, payload.slice(0, 1)))).toBe("InvalidArchiveError");
    expect(
      await invalidTag(
        await archived({}, [...payload, { path: "files/00000003.bin", bytes: binary }]),
      ),
    ).toBe("InvalidArchiveError");
    expect(
      await invalidTag(await archived({}, [...payload, { path: "Sicherung.txt", bytes: binary }])),
    ).toBe("InvalidArchiveError");
    expect(await invalidTag(await Effect.runPromise(zipArchive(payload)))).toBe(
      "InvalidArchiveError",
    );
  });

  it("rejects broken UTF-8 and JSON", async () => {
    expect(await invalidTag(await invalidText(Uint8Array.of(0xff)))).toBe("InvalidArchiveError");
    expect(await invalidTag(await invalidText(strToU8("{broken")))).toBe("InvalidArchiveError");
  });

  it.each([
    { schema: "weg-manager.backup/v2" },
    { created_on: "2026-02-30" },
    { root_folder: "/absolute" },
    { missing_references: [{ from: "Andere Notiz.md", target: "Fehlt.pdf" }] },
    { missing_references: [{ from: original, target: "Fehlt.pdf" }] },
    { missing_references: [{ from: note, target: "" }] },
    { missing_references: [gaps[0], gaps[0]] },
    { files: [] },
  ])("rejects invalid manifest values %j", async (fields) => {
    expect(await invalidTag(await archived(fields))).toBe("InvalidArchiveError");
  });

  it.each([
    { size: -1 },
    { size: markdown.length + 1 },
    { sha256: "0".repeat(64) },
    { path: "Ordner/Datei.txt" },
    { entry: originalEntry },
  ])("rejects inconsistent payload metadata %j", async (fields) => {
    const records = [{ ...manifest.files[0], ...fields }, manifest.files[1]];
    expect(await invalidTag(await archived({ files: records }))).toBe("InvalidArchiveError");
  });

  it.each([
    "../escape.pdf",
    "/absolute.pdf",
    "C:/drive.pdf",
    "Name\\alternative.pdf",
    "Ordner/../escape.pdf",
    "Ordner//Datei.pdf",
    "Ordner/Datei. ",
    "Ordner/NUL.txt",
    "Ordner/COM¹.txt",
    ".obsidian/private.pdf",
    "Ordner/.trash/private.pdf",
    "Ordner/hidden\u007f.pdf",
    "Ordner/hidden\ud800.pdf",
  ])("rejects the unsafe vault target %s", async (path) => {
    expect(
      await invalidTag(
        await archived({ files: [manifest.files[0], file(path, originalEntry, binary)] }),
      ),
    ).toBe("InvalidArchiveError");
  });

  it.each([
    ["Öl.md", "O\u0308L.md"],
    ["Ordner/a.md", "ORDNER/b.md"],
    ["Duplikat.md", "Duplikat.md"],
    ["Folder.md", "folder.md/Notiz.md"],
  ])("rejects colliding destinations %j and %j", async (first, second) => {
    const secondEntry = "files/00000002.md";
    const records = [file(first, noteEntry, markdown), file(second, secondEntry, markdown)];
    expect(
      await invalidTag(
        await archived({ files: records, missing_references: [] }, [
          notePayload,
          { path: secondEntry, bytes: markdown },
        ]),
      ),
    ).toBe("InvalidArchiveError");
  });
});
