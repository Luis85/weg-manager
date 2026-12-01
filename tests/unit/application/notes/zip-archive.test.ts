import { Effect } from "effect";
import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { zipArchive } from "../../../../src/application/notes";

const bytes = Uint8Array.of(0, 7, 255);
const entry = (path: string) => ({ path, bytes });

describe("portable local archives", () => {
  it("preserves exact bytes and Unicode names under explicit paths", async () => {
    const data = await Effect.runPromise(
      zipArchive([entry("Sachstand.md"), entry("Anlagen/Öl.pdf")]),
    );
    const files = unzipSync(data);
    expect(Object.keys(files)).toEqual(["Sachstand.md", "Anlagen/Öl.pdf"]);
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
  ])("refuses unsafe archive paths %j", async (...paths) => {
    const failure = await Effect.runPromise(Effect.flip(zipArchive(paths.map(entry))));
    expect(failure._tag).toBe("InvalidArchiveError");
  });
});
