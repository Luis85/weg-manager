import { Effect } from "effect";
import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { zipArchive } from "../../../../src/application/notes";

const bytes = Uint8Array.of(0, 7, 255);
const entry = (path: string) => ({ path, bytes });

describe("portable local archives", () => {
  it("preserves exact bytes and Unicode names under explicit paths", async () => {
    const data = await Effect.runPromise(
      zipArchive([entry("Sachstand.md"), entry("Anlagen/Öl.pdf"), entry("Anlagen/Plan.pdf")]),
    );
    const files = unzipSync(data);
    expect(Object.keys(files)).toEqual(["Sachstand.md", "Anlagen/Öl.pdf", "Anlagen/Plan.pdf"]);
    expect(files["Anlagen/Öl.pdf"]).toEqual(bytes);
  });

  it.each([
    [],
    ["../escape"],
    ["/absolute"],
    ["X:/drive"],
    ["a\\b"],
    ["a/./b"],
    ["a//b"],
    ["a/"],
    ["A", "a"],
    ["A", "a/contained"],
    ["A/one", "a/two"],
    ["Öl", "O\u0308l"],
    ["__proto__"],
    ["NUL.txt"],
    ["filename. "],
    ["name\u0001.txt"],
  ])("refuses unsafe archive paths %j", async (...paths) => {
    const failure = await Effect.runPromise(Effect.flip(zipArchive(paths.map(entry))));
    expect(failure._tag).toBe("InvalidArchiveError");
  });

  it("rejects entry counts that require ZIP64", async () => {
    const crowded = Array.from({ length: 0xffff }, (_, index) => entry(`${index}.bin`));
    const failure = await Effect.runPromise(Effect.flip(zipArchive(crowded)));
    expect(failure._tag).toBe("InvalidArchiveError");
  });

  it("checks the stored path width in UTF-8 bytes", async () => {
    const oversizedName = [entry("Ö".repeat(0x8000))];
    const failure = await Effect.runPromise(Effect.flip(zipArchive(oversizedName)));
    expect(failure._tag).toBe("InvalidArchiveError");
  });
});
